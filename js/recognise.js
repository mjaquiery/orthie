// Runs the small neural network trained by tools/train_digits.py on a digit grid. No dependencies.
import MODEL from './digit-model.js';

export const { cols: COLS, rows: ROWS } = MODEL;
const NOT_A_DIGIT = 10;
// We know what the child was asked for, so the question is "could this be a 4?", not "what is this?". Generous on purpose.
const MIN_PROB = 0.1; // the target needs at least this
const MIN_SHARE = 0.2; // and at least this share of the best guess's probability
const MIN_HEIGHT = 5; // rows; anything smaller is a dab, not a digit

let weights;
function load() {
  const w = {};
  for (const [k, v] of Object.entries(MODEL)) {
    if (v.data) w[k] = Float32Array.from(Int8Array.from(atob(v.data), (c) => c.charCodeAt(0)), (q) => q * v.scale);
  }
  return w;
}

/** 3x3 convolution, zero padding, then ReLU. x is [row][col][channel], flat. */
function conv(x, h, w, w3, b) {
  const cout = b.length;
  const cin = x.length / (h * w);
  const out = new Float32Array(h * w * cout);
  for (let r = 0; r < h; r++)
    for (let c = 0; c < w; c++) {
      const o = (r * w + c) * cout;
      for (let k = 0; k < cout; k++) out[o + k] = b[k];
      for (let i = 0; i < 3; i++)
        for (let j = 0; j < 3; j++) {
          const [rr, cc] = [r + i - 1, c + j - 1];
          if (rr < 0 || cc < 0 || rr >= h || cc >= w) continue;
          for (let ch = 0; ch < cin; ch++) {
            const v = x[(rr * w + cc) * cin + ch];
            if (!v) continue;
            const at = ((i * 3 + j) * cin + ch) * cout;
            for (let k = 0; k < cout; k++) out[o + k] += v * w3[at + k];
          }
        }
      for (let k = 0; k < cout; k++) if (out[o + k] < 0) out[o + k] = 0;
    }
  return out;
}

function pool(x, h, w) {
  const ch = x.length / (h * w);
  const [H, W] = [h >> 1, w >> 1];
  const out = new Float32Array(H * W * ch).fill(-Infinity);
  for (let r = 0; r < H * 2; r++)
    for (let c = 0; c < W * 2; c++)
      for (let k = 0; k < ch; k++) {
        const o = ((r >> 1) * W + (c >> 1)) * ch + k;
        out[o] = Math.max(out[o], x[(r * w + c) * ch + k]);
      }
  return out;
}

const span = (v) => [Math.min(...v), Math.max(...v)];

/** Black pixels ([col, row]) -> probability of 0..9, and of "not a digit" last. */
export function digitProbs(black) {
  weights ??= load();
  const [x0, x1] = span(black.map((p) => p[0]));
  const [y0, y1] = span(black.map((p) => p[1]));
  // Centre the ink, exactly as centre() does in training, so it doesn't matter where it was drawn.
  const dx = Math.floor((COLS - (x1 - x0 + 1)) / 2) - x0;
  const dy = Math.floor((ROWS - (y1 - y0 + 1)) / 2) - y0;
  let x = new Float32Array(ROWS * COLS);
  for (const [c, r] of black) x[(r + dy) * COLS + c + dx] = 1;
  const { w1, b1, w2, b2, w3, b3, w4, b4 } = weights;
  x = pool(conv(conv(x, ROWS, COLS, w1, b1), ROWS, COLS, w2, b2), ROWS, COLS);
  x = conv(x, ROWS >> 1, COLS >> 1, w3, b3);
  const z = Array.from(b4, (b, k) => x.reduce((s, v, i) => s + v * w4[i * b4.length + k], b));
  const top = Math.max(...z);
  const e = z.map((v) => Math.exp(v - top));
  const sum = e.reduce((a, b) => a + b);
  return e.map((v) => v / sum);
}

/** Could these pixels be the digit we asked for? */
export function looksLike(digit, black) {
  if (!black.length) return false;
  const [y0, y1] = span(black.map((p) => p[1]));
  if (y1 - y0 + 1 < MIN_HEIGHT) return false;
  const p = digitProbs(black);
  return p[digit] >= Math.max(MIN_PROB, MIN_SHARE * Math.max(...p));
}
