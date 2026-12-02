// Run with: npm run test:export   (Node 22+)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { wrapLine, wrapCell } from '../lib/export/pdf.ts';

// A fixed-pitch stand-in for a PDF font: every character is 5 units wide at size 1.
const font = { widthOfTextAtSize: (t: string, size: number) => t.length * 5 * size };

test('a line limit returns the same first lines as a full wrap', () => {
  const text = Array.from({ length: 200 }, (_, i) => `word${i}`).join(' ') + ' ' + 'x'.repeat(500);
  const full = wrapLine(text, font, 1, 60);
  for (const limit of [1, 3, 7]) {
    assert.deepEqual(wrapLine(text, font, 1, 60, limit), full.slice(0, limit));
  }
  const token = 'y'.repeat(1000); // one over-long token, broken by characters
  assert.deepEqual(wrapLine(token, font, 1, 60, 4), wrapLine(token, font, 1, 60).slice(0, 4));
});

test('a long cell is cut to six lines with an ellipsis, without wrapping all of it', () => {
  let calls = 0;
  const counting = { widthOfTextAtSize: (t: string, size: number) => { calls++; return font.widthOfTextAtSize(t, size); } };
  const lines = wrapCell('lorem ipsum '.repeat(50_000), counting, 1, 60);
  assert.equal(lines.length, 6);
  assert.ok(lines[5].endsWith('…'));
  assert.ok(calls < 500, `measured ${calls} times`);
});

test('short cells and many short paragraphs keep their old layout', () => {
  assert.deepEqual(wrapCell('a b', font, 1, 60), ['a b']);
  assert.deepEqual(wrapCell('', font, 1, 60), ['']);
  const many = wrapCell(Array.from({ length: 10_000 }, (_, i) => `p${i}`).join('\n'), font, 1, 60);
  assert.deepEqual(many.slice(0, 5), ['p0', 'p1', 'p2', 'p3', 'p4']);
  assert.equal(many.length, 6);
  assert.ok(many[5].endsWith('…'));
});
