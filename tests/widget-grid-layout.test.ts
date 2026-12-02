// Run: node --experimental-strip-types --no-warnings --test tests/widget-grid-layout.test.ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  GRID_COLS, sizeToWidth, widthToSize, typeToHeight, normalizeRect, sanitizeLayoutMap, buildGridLayout,
  layoutItemsToMap, deriveOrderFromLayout, applyGridLayoutToWidgets, reflowGridLayout, appendLayoutForNewWidget, clearLayouts,
} from '../lib/widgets/grid-layout.ts';

const w = (id: string, extra: any = {}) => ({
  id, title: id, type: 'count', boardSlug: 'b', sourceColumnId: '', size: 'small', icon: 'hash', color: 'blue', order: 0, ...extra,
});
const rect = (items: any[], id: string) => { const it = items.find(i => i.i === id); return it && { x: it.x, y: it.y, w: it.w, h: it.h }; };

test('size <-> width round-trips and heights by type', () => {
  for (const s of ['small', 'medium', 'large'] as const) assert.equal(widthToSize(sizeToWidth(s)), s);
  assert.equal(widthToSize(4), 'small');
  assert.equal(widthToSize(5), 'medium');
  assert.equal(widthToSize(10), 'large');
  assert.equal(typeToHeight('count'), 3);
  assert.equal(typeToHeight('list'), 7);
});

test('normalizeRect rounds, clamps and rejects non-numbers', () => {
  assert.deepEqual(normalizeRect({ x: 11, y: 0, w: 6, h: 3 }), { x: 6, y: 0, w: 6, h: 3 });
  assert.deepEqual(normalizeRect({ x: -2, y: -1, w: 0.4, h: 500 }), { x: 0, y: 0, w: 1, h: 100 });
  assert.deepEqual(normalizeRect({ x: 0.4, y: 2.6, w: 3.5, h: 3 }), { x: 0, y: 3, w: 4, h: 3 });
  assert.equal(normalizeRect({ x: '1', y: 0, w: 1, h: 1 } as any), null);
  assert.equal(normalizeRect({ x: NaN, y: 0, w: 1, h: 1 }), null);
  assert.equal(normalizeRect(null), null);
});

test('sanitizeLayoutMap: {} ok, arrays/non-objects rejected, key cap, bad entries dropped, allowedIds honoured', () => {
  assert.deepEqual(sanitizeLayoutMap({}), { ok: true, layout: {} });
  assert.equal(sanitizeLayoutMap([]).ok, false);
  assert.equal(sanitizeLayoutMap(null).ok, false);
  assert.equal(sanitizeLayoutMap('x').ok, false);
  const many = Object.fromEntries(Array.from({ length: 101 }, (_, i) => [`w${i}`, { x: 0, y: 0, w: 1, h: 1 }]));
  assert.equal(sanitizeLayoutMap(many).ok, false);
  const r = sanitizeLayoutMap({
    good: { x: 11, y: 0, w: 6, h: 3 },
    bad: { x: 'a', y: 0, w: 1, h: 1 },
    'bad key!': { x: 0, y: 0, w: 1, h: 1 },
    [`${'k'.repeat(129)}`]: { x: 0, y: 0, w: 1, h: 1 },
    other: { x: 0, y: 0, w: 2, h: 2 },
  }, { allowedIds: ['good', 'bad', 'bad key!'] });
  assert.equal(r.ok, true);
  if (r.ok) assert.deepEqual(r.layout, { good: { x: 6, y: 0, w: 6, h: 3 } });
});

test('flow wraps rows and respects order', () => {
  const items = buildGridLayout([
    w('c', { order: 2, size: 'small' }),
    w('a', { order: 0, size: 'medium', type: 'list' }),
    w('b', { order: 1, size: 'medium' }),
  ]);
  assert.deepEqual(rect(items, 'a'), { x: 0, y: 0, w: 6, h: 7 });
  assert.deepEqual(rect(items, 'b'), { x: 6, y: 0, w: 6, h: 3 });
  assert.deepEqual(rect(items, 'c'), { x: 0, y: 7, w: 3, h: 3 });
  assert.equal(items.find(i => i.i === 'a')!.minH, 4);
});

test('precedence: override beats admin layout beats flow; flow starts below pinned items (no overlap)', () => {
  const widgets = [
    w('pinned', { order: 0, type: 'list', size: 'large', layout: { x: 0, y: 0, w: 12, h: 7 } }),
    w('free', { order: 1 }),
    w('both', { order: 2, layout: { x: 0, y: 20, w: 3, h: 3 } }),
  ];
  const items = buildGridLayout(widgets, { both: { x: 9, y: 0, w: 3, h: 3 } });
  assert.deepEqual(rect(items, 'pinned'), { x: 0, y: 0, w: 12, h: 7 });
  assert.deepEqual(rect(items, 'both'), { x: 9, y: 0, w: 3, h: 3 });
  // the unsaved widget lands under the full-width row, not at (0,0)
  assert.deepEqual(rect(items, 'free'), { x: 0, y: 7, w: 3, h: 3 });
  // inputs untouched
  assert.equal((widgets[1] as any).layout, undefined);
});

test('a partial admin layout fills w/h from size/type', () => {
  const items = buildGridLayout([w('p', { size: 'medium', type: 'pie_chart', layout: { x: 3, y: 1 } })]);
  assert.deepEqual(rect(items, 'p'), { x: 3, y: 1, w: 6, h: 7 });
});

test('deriveOrderFromLayout sorts by y then x, stable, and keeps widgets without rectangles last', () => {
  const widgets = [w('a', { order: 0 }), w('b', { order: 1 }), w('c', { order: 2 }), w('d', { order: 3 })];
  const out = deriveOrderFromLayout(widgets, { a: { x: 6, y: 0, w: 3, h: 3 }, b: { x: 0, y: 3, w: 3, h: 3 }, c: { x: 0, y: 0, w: 3, h: 3 } });
  assert.deepEqual(out.map(x => x.id), ['c', 'a', 'b', 'd']);
  assert.deepEqual(out.map(x => x.order), [0, 1, 2, 3]);
});

test('applyGridLayoutToWidgets writes layout, syncs size with width and re-derives order', () => {
  const widgets = [w('a', { order: 0 }), w('b', { order: 1, size: 'small' })];
  const out = applyGridLayoutToWidgets(widgets, [
    { i: 'a', x: 0, y: 5, w: 3, h: 3 },
    { i: 'b', x: 0, y: 0, w: 11, h: 3 },
  ]);
  const a = out.find(x => x.id === 'a')!;
  const b = out.find(x => x.id === 'b')!;
  assert.deepEqual(b.layout, { x: 0, y: 0, w: 11, h: 3 });
  assert.equal(b.size, 'large');
  assert.equal(b.order, 0);
  assert.equal(a.order, 1);
  assert.deepEqual(out.map(x => x.id), ['b', 'a']);
});

test('reflowGridLayout keeps each widget w/h and re-flows x/y in order', () => {
  const widgets = [
    w('a', { order: 0, layout: { x: 6, y: 9, w: 6, h: 3 } }),
    w('b', { order: 1, layout: { x: 0, y: 0, w: 9, h: 4 } }),
    w('c', { order: 2, size: 'small' }),
  ];
  const out = reflowGridLayout(widgets);
  assert.deepEqual(out[0].layout, { x: 0, y: 0, w: 6, h: 3 });
  assert.deepEqual(out[1].layout, { x: 0, y: 3, w: 9, h: 4 });
  assert.deepEqual(out[2].layout, { x: 9, y: 3, w: 3, h: 3 });
});

test('appendLayoutForNewWidget places below everything; clearLayouts strips rectangles', () => {
  const existing = [w('a', { layout: { x: 0, y: 2, w: 12, h: 7 } }), w('b')];
  const added = appendLayoutForNewWidget(w('n', { type: 'list', size: 'large' }), existing);
  assert.deepEqual(added.layout, { x: 0, y: 9, w: GRID_COLS, h: 7 });
  const cleared = clearLayouts([added, existing[1]]);
  assert.equal('layout' in cleared[0], false);
  assert.equal(cleared[1], existing[1]);
});

test('layoutItemsToMap normalises and drops malformed items', () => {
  assert.deepEqual(layoutItemsToMap([{ i: 'a', x: 11, y: 0, w: 6, h: 3 }, { i: 'b', x: NaN, y: 0, w: 1, h: 1 }]), { a: { x: 6, y: 0, w: 6, h: 3 } });
});
