// All geometry is in glyph units, so scoring doesn't depend on screen size.
const COVER_NEEDED = 0.85; // fraction of the letter's outline that has ink near it
const PRECISION_NEEDED = 0.6; // fraction of ink that lies near the letter (stops scribbling)

export function bounds(strokes) {
  const pts = strokes.flat();
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  const [minX, maxX, minY, maxY] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  return { minX, maxX, minY, maxY, w: maxX - minX, h: maxY - minY };
}

/** Points along every stroke, at most `step` apart. */
export function densify(strokes, step) {
  const out = [];
  for (const s of strokes) {
    if (s.length) out.push(s[0]);
    for (let i = 1; i < s.length; i++) {
      const [a, b] = [s[i - 1], s[i]];
      const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / step));
      for (let k = 1; k <= n; k++) out.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]);
    }
  }
  return out;
}

export function makeTarget(strokes) {
  const b = bounds(strokes);
  const size = Math.max(b.w, b.h);
  const tol = size * 0.15;
  return { strokes, b, size, tol, samples: densify(strokes, tol / 3) };
}

const SCALES = [0.6, 0.75, 0.9, 1.05, 1.2, 1.4]; // how big the child drew it, relative to the pad's guide size
const [M_MIN, M_MAX] = [0.6, 1.4]; // outside this a "letter" is a dot or bigger than the pad
const MAX_POINTS = 400;

/**
 * Place the target at scale m, offset (tx, ty) in ink space; how well do target and ink agree?
 * `obj` ranks placements: coverage and precision, nudged by how close the ink hugs the target so that, of
 * several placements that all pass, the one at the size the child actually drew wins.
 */
function fitScore(t, pts, m, tx, ty) {
  const r2 = (t.tol * m) ** 2;
  const ns = t.samples.length;
  const sx = new Float64Array(ns);
  const sy = new Float64Array(ns);
  t.samples.forEach(([x, y], i) => [sx[i], sy[i]] = [x * m + tx, y * m + ty]);
  let hit = 0;
  for (let i = 0; i < ns; i++) {
    for (const p of pts) {
      if ((p[0] - sx[i]) ** 2 + (p[1] - sy[i]) ** 2 <= r2) {
        hit++;
        break;
      }
    }
  }
  let near = 0;
  let off = 0;
  for (const p of pts) {
    let min = Infinity;
    for (let i = 0; i < ns; i++) min = Math.min(min, (p[0] - sx[i]) ** 2 + (p[1] - sy[i]) ** 2);
    if (min <= 2.56 * r2) near++;
    off += Math.min(Math.sqrt(min) / t.tol, 2) / 2;
  }
  const [cov, prec] = [hit / ns, near / pts.length];
  return { cov, prec, obj: cov * prec * (0.7 + 0.3 * (1 - off / pts.length)) };
}

/**
 * `ink` is an array of strokes, each an array of [x, y]. The letter may be drawn anywhere and at any
 * (reasonable) size: we search for the placement that fits the ink best. progress is 0..1; done when traced well enough.
 * fit = { m, tx, ty } maps glyph coordinates into ink coordinates.
 */
export function score(target, ink) {
  let pts = densify(ink, (target.tol * M_MIN) / 3);
  if (!pts.length) return { coverage: 0, precision: 0, progress: 0, done: false, fit: null };
  if (pts.length > MAX_POINTS) {
    const k = Math.ceil(pts.length / MAX_POINTS);
    pts = pts.filter((_, i) => i % k === 0);
  }
  let best = null;
  const consider = (m, tx, ty) => {
    const f = fitScore(target, pts, m, tx, ty);
    if (!best || f.obj > best.obj) best = { ...f, m, tx, ty };
  };
  const [x0, x1] = [Math.min(...pts.map((p) => p[0])), Math.max(...pts.map((p) => p[0]))];
  const [y0, y1] = [Math.min(...pts.map((p) => p[1])), Math.max(...pts.map((p) => p[1]))];
  const { b } = target;
  // Start points: line the ink's edges/centre up with the glyph's edges/centre at each size, plus "as guided".
  consider(1, 0, 0);
  for (const m of SCALES)
    for (const [ix, gx] of [[x0, b.minX], [(x0 + x1) / 2, (b.minX + b.maxX) / 2], [x1, b.maxX]])
      for (const [iy, gy] of [[y0, b.minY], [(y0 + y1) / 2, (b.minY + b.maxY) / 2], [y1, b.maxY]]) consider(m, ix - gx * m, iy - gy * m);
  // Then nudge the best one around.
  let step = (target.tol * best.m) / 2;
  let ds = 0.08;
  for (let i = 0; i < 14; i++) {
    const before = best;
    const { m, tx, ty } = best;
    for (const [dm, dx, dy] of [[0, step, 0], [0, -step, 0], [0, 0, step], [0, 0, -step], [ds, 0, 0], [-ds, 0, 0]])
      consider(Math.min(M_MAX, Math.max(M_MIN, m * (1 + dm))), tx + dx, ty + dy);
    if (best === before) [step, ds] = [step / 2, ds / 2];
  }
  const { cov: coverage, prec: precision, m, tx, ty } = best;
  const done = coverage >= COVER_NEEDED && precision >= PRECISION_NEEDED;
  const progress = Math.min(coverage / COVER_NEEDED, 1) * Math.min(precision / PRECISION_NEEDED, 1);
  return { coverage, precision, progress: done ? 1 : Math.min(progress, 0.99), done, fit: { m, tx, ty } };
}
