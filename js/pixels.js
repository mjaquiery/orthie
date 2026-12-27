// The pixel grid. Everything is in cell units: [col, row] is the centre of a pixel.
import { bounds, makeTarget, score } from './score.js';

export const GRIDS = {
  letter: { cols: 20, rows: 30, margin: 3 },
  digit: { cols: 8, rows: 12, margin: 1 },
};
const COVER_NEEDED = 0.95; // stricter than freehand: the grid already tidies up wobbles, and a missing stroke should be noticed
const MAX_INK = 2.2; // black pixels allowed, as a multiple of a perfect one-pixel-wide glyph (stops filling the grid in)

/** Every pixel on the straight line between two pixels, ends included. */
export function line([x0, y0], [x1, y1]) {
  const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
  return Array.from({ length: n + 1 }, (_, i) => (n ? [Math.round(x0 + ((x1 - x0) * i) / n), Math.round(y0 + ((y1 - y0) * i) / n)] : [x0, y0]));
}

/** Pixels covered by the strokes, in drawing order, without repeats. */
export function rasterise(strokes, { m, tx, ty } = { m: 1, tx: 0, ty: 0 }) {
  const seen = new Map();
  for (const s of strokes) {
    const pts = s.map(([x, y]) => [Math.round(x * m + tx), Math.round(y * m + ty)]);
    for (let i = 0; i < pts.length; i++) for (const p of line(pts[Math.max(0, i - 1)], pts[i])) seen.set(p.join(), p);
  }
  return [...seen.values()];
}

/** Fit a glyph to the grid. `cells` is the pixel version shown as the guide. */
export function makePixelTarget(glyph, grid) {
  const { cols, rows, margin } = grid;
  const b = bounds(glyph);
  const scale = Math.min((cols - 1 - 2 * margin) / (b.w || 0.01), (rows - 1 - 2 * margin) / (b.h || 0.01));
  const ox = Math.round((cols - 1 - b.w * scale) / 2) - b.minX * scale;
  const oy = Math.round((rows - 1 - b.h * scale) / 2) - b.minY * scale;
  const target = makeTarget(glyph.map((s) => s.map(([x, y]) => [ox + x * scale, oy + y * scale])));
  return { ...target, grid, cells: rasterise(target.strokes) };
}

/** How well do the black pixels (array of [col, row]) make the target? */
export function judge(target, black) {
  const s = score(target, black.map((p) => [p]));
  if (!s.fit) return s;
  const thrift = Math.min(1, (MAX_INK * target.cells.length * s.fit.m) / black.length);
  const done = s.done && s.coverage >= COVER_NEEDED && thrift === 1;
  return { ...s, done, progress: done ? 1 : Math.min(0.99, s.progress * thrift) };
}
