import test from 'node:test';
import assert from 'node:assert/strict';
import { GLYPHS } from '../js/glyphs.js';
import { WORDS, SOUNDS } from '../js/data.js';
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
