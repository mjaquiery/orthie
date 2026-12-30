import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GLYPHS } from '../js/glyphs.js';
import { GRIDS, makePixelTarget, toPad } from '../js/pixels.js';
import { COLS, ROWS, digitProbs, looksLike } from '../js/recognise.js';

// Handwriting the model never saw in training (MNIST test set, drawn on the grid).
const samples = JSON.parse(readFileSync(new URL('./digits.json', import.meta.url)));
// Each pixel as a tap, in pad units.
const taps = (cells) => cells.map(([x, y]) => [[(x + 0.5) / COLS, (y + 0.5) / COLS]]);
const ink = (rows) => rows.flatMap((s, y) => [...s].flatMap((c, x) => (c === '#' ? [[x, y]] : [])));

test('the model was trained for the digit grid in use', () => assert.deepEqual([COLS, ROWS], [GRIDS.digit.cols, GRIDS.digit.rows]));

test('gives the same probabilities as the training code', () => {
  for (const s of samples.filter((s) => s.probs)) digitProbs(ink(s.rows)).forEach((p, i) => assert.ok(Math.abs(p - s.probs[i]) < 0.001));
});

for (const [set, minRight, maxWrong] of [['neat', 0.95, 0.03], ['messy', 0.92, 0.04], ['very messy', 0.86, 0.06]]) {
  test(`${set} handwriting: right digit accepted, wrong ones refused`, () => {
    const mine = samples.filter((s) => s.set === set);
    let [right, wrong] = [0, 0];
    for (const s of mine) for (let d = 0; d < 10; d++) if (looksLike(d, taps(ink(s.rows)))) d === s.digit ? right++ : wrong++;
    assert.ok(right / mine.length >= minRight, `right ${right / mine.length}`);
    assert.ok(wrong / mine.length / 9 <= maxWrong, `wrong ${wrong / mine.length / 9}`);
  });
}

const guide = (d, fit) => toPad(makePixelTarget(GLYPHS[d], GRIDS.digit).strokes, GRIDS.digit, fit);

test('the guide for every digit is accepted at any size, anywhere, with a palm resting on the pad', () => {
  for (let d = 0; d < 10; d++) {
    assert.ok(looksLike(d, guide(d)), `${d}`);
    assert.ok(looksLike(d, guide(d, { m: 0.4, tx: 4, ty: 6 })), `${d} small, in the corner`);
    assert.ok(looksLike(d, [...guide(d), [[0.98, 1.45], [0.97, 1.46]]]), `${d} with a dab`);
  }
});

test('nothing, a dab and scribbling all over are not digits', () => {
  const zigzag = Array.from({ length: 41 }, (_, i) => [i % 2 ? 0.95 : 0.05, 0.05 + i * 0.035]);
  for (let d = 0; d < 10; d++) for (const path of [[], [[[0.5, 0.5], [0.5, 0.52]]], [zigzag]]) assert.ok(!looksLike(d, path), `${d}`);
});
