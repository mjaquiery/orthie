import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GLYPHS } from '../js/glyphs.js';
import { GRIDS, makePixelTarget } from '../js/pixels.js';
import { COLS, ROWS, digitProbs, looksLike } from '../js/recognise.js';

// Handwriting the model never saw in training (MNIST test set, drawn on the grid).
const samples = JSON.parse(readFileSync(new URL('./digits.json', import.meta.url)));
const ink = (rows) => rows.flatMap((s, y) => [...s].flatMap((c, x) => (c === '#' ? [[x, y]] : [])));

test('the model was trained for the digit grid in use', () => assert.deepEqual([COLS, ROWS], [GRIDS.digit.cols, GRIDS.digit.rows]));

test('gives the same probabilities as the training code', () => {
  for (const s of samples.filter((s) => s.probs)) digitProbs(ink(s.rows)).forEach((p, i) => assert.ok(Math.abs(p - s.probs[i]) < 0.001));
});

for (const [set, minRight, maxWrong] of [['neat', 0.96, 0.03], ['messy', 0.94, 0.04], ['very messy', 0.88, 0.06]]) {
  test(`${set} handwriting: right digit accepted, wrong ones refused`, () => {
    const mine = samples.filter((s) => s.set === set);
    let [right, wrong] = [0, 0];
    for (const s of mine) for (let d = 0; d < 10; d++) if (looksLike(d, ink(s.rows))) d === s.digit ? right++ : wrong++;
    assert.ok(right / mine.length >= minRight, `right ${right / mine.length}`);
    assert.ok(wrong / mine.length / 9 <= maxWrong, `wrong ${wrong / mine.length / 9}`);
  });
}

test('the guide shown for every digit is accepted, wherever it is drawn', () => {
  for (let d = 0; d < 10; d++) {
    const { cells } = makePixelTarget(GLYPHS[d], GRIDS.digit);
    assert.ok(looksLike(d, cells), `${d}`);
    assert.ok(looksLike(d, cells.map(([x, y]) => [x + 1, y - 1])), `${d} moved`);
  }
});

test('nothing, a dab and a filled-in grid are not digits', () => {
  const full = Array.from({ length: COLS * ROWS }, (_, i) => [i % COLS, Math.floor(i / COLS)]);
  for (let d = 0; d < 10; d++) for (const b of [[], [[3, 3], [3, 4]], full]) assert.ok(!looksLike(d, b), `${d}`);
});
