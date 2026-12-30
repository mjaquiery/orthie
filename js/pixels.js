// The pixel grid. The finger's path is kept in pad units (x 0..1, y 0..1.5) and turned into pixels twice:
// thick ones on the grid the child sees (any size), thin ones on a fixed coarse grid (GRIDS) for judging.
import { bounds, densify, makeTarget, score } from './score.js';

export const PAD_H = 1.5; // the pad is 2:3

// Judging grids; [col, row] is the centre of a pixel.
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

/** Judging-grid strokes, optionally moved and scaled, in pad units. */
export const toPad = (strokes, { cols }, { m, tx, ty } = { m: 1, tx: 0, ty: 0 }) =>
  strokes.map((s) => s.map(([x, y]) => [(x * m + tx + 0.5) / cols, (y * m + ty + 0.5) / cols]));

/** Pixels a round brush covers along the strokes, in drawing order. `brush` is its width in pad units. */
export function stamp(strokes, cols, brush) {
  const rows = cols * PAD_H;
  const r = (brush * cols) / 2;
  const seen = new Map();
  const add = (x, y) => x >= 0 && y >= 0 && x < cols && y < rows && seen.set(`${x},${y}`, [x, y]);
  for (const [u, v] of densify(strokes, 0.5 / cols)) {
    const [cx, cy] = [u * cols, v * cols];
    add(Math.floor(cx), Math.floor(cy)); // however thin the brush, the pixel under the finger
    for (let y = Math.floor(cy - r); y <= cy + r; y++)
      for (let x = Math.floor(cx - r); x <= cx + r; x++) if (Math.hypot(x + 0.5 - cx, y + 0.5 - cy) <= r) add(x, y);
  }
  return [...seen.values()];
}

/** The one-pixel-wide trace of the finger on a judging grid. */
export const trace = (path, { cols }) => stamp(path, cols, 0);

/** How well do the black pixels (array of [col, row]) make the target? */
export function judge(target, black) {
  const s = score(target, black.map((p) => [p]));
  if (!s.fit) return s;
  const thrift = Math.min(1, (MAX_INK * target.cells.length * s.fit.m) / black.length);
  const done = s.done && s.coverage >= COVER_NEEDED && thrift === 1;
  return { ...s, done, progress: done ? 1 : Math.min(0.99, s.progress * thrift) };
}
