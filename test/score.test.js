import test from 'node:test';
import assert from 'node:assert/strict';
import { GLYPHS } from '../js/glyphs.js';
import { WORDS, SOUNDS } from '../js/data.js';
import { GRIDS, makePixelTarget, rasterise, judge, toPad, trace, stamp } from '../js/pixels.js';
import { makeTarget, score, densify } from '../js/score.js';

let seed = 1;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5;

for (const [ch, strokes] of Object.entries(GLYPHS)) {
  test(`glyph ${ch}: wobbly trace completes, partial trace and scribble do not`, () => {
    const t = makeTarget(strokes);
    const wobbly = strokes.map((s) => densify([s], t.tol / 3).map(([x, y]) => [x + rnd() * t.tol * 0.8, y + rnd() * t.tol * 0.8]));
    assert.ok(score(t, wobbly).done, 'traced');

    for (const [m, dx, dy] of [[0.65, -0.5, 0.4], [1.3, 0.7, -0.3]]) {
      const moved = wobbly.map((s) => s.map(([x, y]) => [x * m + dx * t.size, y * m + dy * t.size]));
      assert.ok(score(t, moved).done, `traced at scale ${m} elsewhere`);
    }

    const longest = wobbly.reduce((a, s) => (s.length > a.length ? s : a));
    assert.ok(!score(t, [longest.slice(0, Math.floor(longest.length / 4))]).done, 'a quarter of one stroke');

    const scribble = [];
    for (let x = t.b.minX - t.size; x <= t.b.maxX + t.size; x += t.tol / 2) for (let y = t.b.minY - t.size; y <= t.b.maxY + t.size; y += t.tol / 2) scribble.push([x, y]);
    assert.ok(!score(t, [scribble]).done, 'scribble everywhere');
  });
}

test('empty ink scores zero', () => assert.equal(score(makeTarget(GLYPHS.A), []).progress, 0));

test('every letter has glyphs, sounds and words; every digit has a glyph', () => {
  for (const c of 'abcdefghijklmnopqrstuvwxyz') {
    assert.ok(GLYPHS[c] && GLYPHS[c.toUpperCase()] && SOUNDS[c] && WORDS[c]?.length, c);
    for (const [w] of WORDS[c]) assert.equal(w[0], c, `${w} starts with ${c}`);
  }
  for (const d of '0123456789') assert.ok(GLYPHS[d], d);
});

for (const [ch, strokes] of Object.entries(GLYPHS)) {
  test(`pixels ${ch}: guide fits the grid and completes; a third of it or a full grid does not`, () => {
    const grid = GRIDS[/\d/.test(ch) ? 'digit' : 'letter'];
    const t = makePixelTarget(strokes, grid);
    assert.ok(t.cells.every(([x, y]) => x >= 0 && y >= 0 && x < grid.cols && y < grid.rows), 'in the grid');
    assert.ok(judge(t, t.cells).done, 'guide pixels');
    assert.ok(judge(t, trace(toPad(t.strokes, grid), grid)).done, 'finger following the guide');
    assert.ok(judge(t, rasterise(t.strokes, { m: 0.75, tx: 1, ty: 1 })).done, 'smaller, elsewhere');
    assert.ok(!judge(t, t.cells.slice(0, Math.floor(t.cells.length / 3))).done, 'a third of it');
    const full = Array.from({ length: grid.cols * grid.rows }, (_, i) => [i % grid.cols, Math.floor(i / grid.cols)]);
    assert.ok(!judge(t, full).done, 'full grid');
  });
}

test('brush: a dot is round and as wide as asked, a thin one still marks a pixel', () => {
  const dot = stamp([[[0.5, 0.75]]], 40, 0.1);
  assert.equal(new Set(dot.map((p) => p[0])).size, 4);
  assert.equal(dot.length, 12); // 4x4 without its corners
  assert.equal(stamp([[[0.5, 0.75]]], 40, 0).length, 1);
});
