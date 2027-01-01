import { GLYPHS } from './glyphs.js';
import { GRIDS, PAD_H, stamp, trace, toPad, makePixelTarget, judge } from './pixels.js';
import { bounds } from './score.js';
import { looksLike, withoutDabs } from './recognise.js';
import { WORDS, SOUNDS, NUMBER_WORDS, COUNT_THEMES, BLOCK_COLOURS } from './data.js';
import { speak, stopSpeech, unlockAudio, chime } from './audio.js';

const $ = (id) => document.getElementById(id);
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const [menu, game, pic, word, pad, cv, skip, wipe, back, confetti] = ['menu', 'game', 'pic', 'word', 'pad', 'ink', 'skip', 'wipe', 'back', 'confetti'].map($);
const ctx = cv.getContext('2d');

const IDLE_GUIDE = 10; // s without touch before the guide pixels appear
const IDLE_ANIM = 20; // s without touch before the guide draws itself
const NEXT_MS = 5000;
const SETTLE_MS = 900; // a digit is judged once the finger has been off this long, as half an 8 can pass for one
const [WHITE, BLACK, GRID, GUIDE, DEMO] = ['#fff', '#111', '#d5d2e3', '#cfc4ee', '#ffb703'];
const RAINBOW = ['#ff5d8f', '#ffb703', '#43d17a', '#3fa7ff', '#a66cff'];

let mode;
let round = null; // current round, null in the menu
// How the pad looks; changing these never changes how a drawing is judged.
const COLS = [20, 30, 40, 50, 60, 80, 100];
const BRUSHES = [0.025, 0.05, 0.075, 0.1, 0.125, 0.15, 0.2]; // of the pad's width
const look = { cols: 40, brush: 0.1 };
try {
  const saved = JSON.parse(localStorage.getItem('orthie-look'));
  if (COLS.includes(saved?.cols) && BRUSHES.includes(saved?.brush)) Object.assign(look, saved);
} catch {} // nothing saved, or storage is off

let cell = 0; // canvas pixels per grid pixel
let blank; // the empty grid, drawn once
const pointers = new Map(); // pointerId -> stroke being drawn
let lastEval = 0;
let settle; // timer for judging a digit

/* ---------- rounds ---------- */

function chooseTarget() {
  const kind = mode === 'both' ? pick(['letter', 'digit']) : mode === 'digits' ? 'digit' : 'letter';
  const pool = kind === 'digit' ? '0123456789'.split('') : Object.keys(WORDS).flatMap((c) => [c, c.toUpperCase()]);
  let ch;
  do ch = pick(pool); while (ch === round?.ch && pool.length > 1);
  return { kind, ch };
}

function buildPicture(t) {
  pic.replaceChildren();
  let n, make;
  if (t.kind === 'letter') {
    [t.word, t.emoji] = pick(WORDS[t.ch.toLowerCase()]);
    [n, make] = [1, () => Object.assign(document.createElement('div'), { textContent: t.emoji })];
  } else {
    n = +t.ch;
    const [emoji, one, many] = pick(pick(COUNT_THEMES));
    t.noun = [one, many];
    make = () => {
      const d = document.createElement('div');
      if (emoji) d.textContent = emoji;
      else {
        d.className = 'block';
        d.style.setProperty('--c', BLOCK_COLOURS[n]);
        d.innerHTML = '<i></i><i></i><b></b>';
      }
      return d;
    };
  }
  const [vh, vw] = n <= 1 ? [42, 28] : n === 2 ? [30, 26] : n <= 4 ? [24, 13] : n <= 6 ? [20, 13] : [17, 8.5]; // fits beside the pad
  pic.style.setProperty('--s', `min(${vh}vh, ${vw}vw)`);
  pic.classList.toggle('empty', n === 0);
  for (let i = 0; i < n; i++) {
    const d = make();
    d.classList.add('item');
    d.style.setProperty('--d', -Math.random() * 2 + 's');
    pic.append(d);
  }
  pic.style.setProperty('--lvl', 0);
}

function showWord(t) {
  word.replaceChildren();
  if (t.kind === 'digit') word.textContent = t.ch;
  else {
    const text = t.ch === t.ch.toUpperCase() ? t.word[0].toUpperCase() + t.word.slice(1) : t.word;
    for (const c of text) {
      const s = Object.assign(document.createElement('span'), { textContent: c });
      s.classList.toggle('hl', c.toLowerCase() === t.ch.toLowerCase());
      word.append(s);
    }
  }
  word.classList.remove('show');
  void word.offsetWidth; // restart the pop animation
  word.classList.add('show');
}

function speakTarget() {
  const t = round;
  if (t.kind === 'digit') {
    const n = +t.ch;
    const w = NUMBER_WORDS[n];
    const [one, many] = t.noun;
    return speak([`There ${n === 1 ? 'is' : 'are'} ${n === 0 ? 'no' : w} ${n === 1 ? one : many}.`, `${w[0].toUpperCase() + w.slice(1)}.`]);
  }
  const [name, sound] = SOUNDS[t.ch.toLowerCase()];
  speak([`${name} is for ${t.word}.`, sound + '.', sound + '.', t.word + '.']);
}

function newRound() {
  clearTimeout(round?.timer);
  clearTimeout(settle);
  confetti.replaceChildren();
  const t = chooseTarget();
  buildPicture(t);
  pic.classList.remove('party');
  pad.classList.remove('party');
  word.classList.remove('show');
  word.replaceChildren();
  skip.hidden = true;
  pointers.clear();
  wipe.hidden = false;
  round = { ...t, target: makePixelTarget(GLYPHS[t.ch], GRIDS[t.kind]), path: [], black: new Map(), lastTouch: performance.now(), guideShown: false, guideA: 0, done: false, lvl: 0 };
  layout();
  speakTarget();
}

function celebrate() {
  const r = round;
  r.done = true;
  r.doneAt = performance.now();
  pointers.clear();
  setLevel(1);
  pic.classList.add('party');
  pad.classList.add('party');
  showWord(r);
  chime();
  speak(r.kind === 'digit' ? [NUMBER_WORDS[+r.ch] + '!'] : [r.word + '!'], 0.8);
  for (let i = 0; i < 28; i++) {
    const s = Object.assign(document.createElement('span'), { textContent: pick(['⭐', '🎉', '✨', '💖', '🫧']) });
    s.style.cssText = `left:${Math.random() * 100}vw;animation-delay:${Math.random() * 1.5}s;font-size:${4 + Math.random() * 5}vh`;
    confetti.append(s);
  }
  skip.hidden = false;
  wipe.hidden = true;
  r.timer = setTimeout(newRound, NEXT_MS);
}

function setLevel(p) {
  const q = Math.round(p * 10) / 10; // steps, so the CSS animation isn't restarted every move
  if (q === round.lvl) return;
  round.lvl = q;
  pic.style.setProperty('--lvl', q);
}

/** `final` = the child has paused, so a digit may now be judged. */
function evaluate(final = false) {
  const r = round;
  if (!r || r.done) return;
  lastEval = performance.now();
  const sc = judge(r.target, trace(r.path, r.target.grid));
  setLevel(sc.progress);
  // Letters go by the template; digits by the handwriting model, with the template only driving the picture.
  const done = r.kind === 'digit' ? final && looksLike(+r.ch, r.path) : sc.done;
  if (done && !pointers.size) { // let the child finish the stroke first
    // Where, and as big as, the child drew it.
    r.fit = r.kind === 'digit' ? fitBox(r) : sc.fit;
    restamp();
    celebrate();
  }
}

/* ---------- drawing surface ---------- */

/** Put the target over the child's drawing by matching height and centre. */
function fitBox({ path, target: { b, grid } }) {
  const ink = bounds(withoutDabs(path));
  const m = (ink.h * grid.cols) / b.h;
  const at = (min, size) => (min + size / 2) * grid.cols - 0.5;
  return { m, tx: at(ink.minX, ink.w) - (b.minX + b.w / 2) * m, ty: at(ink.minY, ink.h) - (b.minY + b.h / 2) * m };
}

const put = (cells) => cells.forEach((p) => round.black.set(p.join(), p));

/** Work out every pixel again from the strokes. */
function restamp() {
  const { strokes, grid } = round.target;
  round.guide = stamp(toPad(strokes, grid), look.cols, look.brush);
  round.perfect = round.fit && stamp(toPad(strokes, grid, round.fit), look.cols, look.brush);
  round.black.clear();
  put(stamp(round.path, look.cols, look.brush));
}

function layout() {
  if (!round) return;
  const { cols } = look;
  const rows = cols * PAD_H;
  // Whole-number cells, so every grid pixel is exactly the same size and stays crisp.
  cell = Math.max(1, Math.floor((pad.clientHeight * Math.min(window.devicePixelRatio || 1, 2)) / rows));
  cv.width = cols * cell;
  cv.height = rows * cell;
  blank = Object.assign(document.createElement('canvas'), { width: cv.width, height: cv.height });
  const g = blank.getContext('2d');
  g.fillStyle = GRID;
  g.fillRect(0, 0, cv.width, cv.height);
  g.fillStyle = WHITE;
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) g.fillRect(x * cell, y * cell, cell - 1, cell - 1);
  restamp();
}

function fillCell([x, y], colour) {
  ctx.fillStyle = colour;
  ctx.fillRect(x * cell, y * cell, cell - 1, cell - 1); // the 1px left over is the grid line
}

let lastFrame = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = (now - lastFrame) / 1000;
  lastFrame = now;
  const r = round;
  if (!r || !cell) return;
  const cells = r.guide;
  ctx.drawImage(blank, 0, 0);

  if (r.done) {
    // The child's pixels give way to a perfect rainbow version, drawn pixel by pixel.
    const t = (now - r.doneAt) / 1000;
    ctx.globalAlpha = Math.max(0, 1 - t / 0.8);
    for (const p of r.black.values()) fillCell(p, BLACK);
    ctx.globalAlpha = 1;
    r.perfect.slice(0, Math.ceil((t / 0.8) * r.perfect.length)).forEach((p) => fillCell(p, RAINBOW[Math.floor(p[1] / (look.cols * 0.15) + t * 6) % RAINBOW.length]));
    return;
  }

  const idle = pointers.size ? 0 : (now - r.lastTouch) / 1000;
  if (idle >= IDLE_GUIDE) r.guideShown = true;
  r.guideA = r.guideShown ? Math.min(1, r.guideA + dt / 1.5) : 0;
  ctx.globalAlpha = r.guideA;
  for (const p of cells) fillCell(p, GUIDE);
  ctx.globalAlpha = 1;
  for (const p of r.black.values()) fillCell(p, BLACK);
  if (idle >= IDLE_ANIM) {
    const t = (idle - IDLE_ANIM) % 4; // 3s to draw, 1s to admire
    cells.slice(0, Math.ceil((t / 3) * cells.length)).forEach((p) => fillCell(p, DEMO));
  }
}

/* ---------- input ---------- */

/** Add to the stroke, and turn the pixels under the brush black. */
function paint(e) {
  const rect = cv.getBoundingClientRect();
  const clamp = (v, max) => Math.min(max, Math.max(0, v));
  const stroke = pointers.get(e.pointerId);
  stroke.push([clamp((e.clientX - rect.left) / rect.width, 1), clamp((e.clientY - rect.top) / rect.width, PAD_H)]);
  put(stamp([stroke.slice(-2)], look.cols, look.brush));
  round.lastTouch = performance.now();
}

cv.addEventListener('pointerdown', (e) => {
  if (!round || round.done) return;
  clearTimeout(settle);
  cv.setPointerCapture(e.pointerId);
  const stroke = [];
  round.path.push(stroke);
  pointers.set(e.pointerId, stroke);
  paint(e);
});
cv.addEventListener('pointermove', (e) => {
  if (!pointers.has(e.pointerId)) return;
  const events = e.getCoalescedEvents?.() ?? [];
  for (const ev of events.length ? events : [e]) paint(ev);
  if (performance.now() - lastEval > 250) evaluate();
});
const lift = (e) => {
  if (!pointers.delete(e.pointerId) || !round) return;
  round.lastTouch = performance.now();
  evaluate();
  clearTimeout(settle);
  if (!pointers.size) settle = setTimeout(() => evaluate(true), SETTLE_MS);
};
cv.addEventListener('pointerup', lift);
cv.addEventListener('pointercancel', lift);

/* ---------- menu & buttons ---------- */

function start(m) {
  mode = m;
  unlockAudio();
  menu.hidden = true;
  game.hidden = back.hidden = false;
  newRound();
}

function toMenu() {
  clearTimeout(round?.timer);
  clearTimeout(settle);
  round = null;
  stopSpeech();
  confetti.replaceChildren();
  game.hidden = back.hidden = true;
  menu.hidden = false;
}

for (const b of menu.querySelectorAll('[data-mode]')) b.addEventListener('click', () => start(b.dataset.mode));
back.addEventListener('click', toMenu);
skip.addEventListener('click', newRound);
wipe.addEventListener('click', () => {
  if (!round || round.done) return;
  clearTimeout(settle);
  round.black.clear();
  round.path = [];
  pointers.clear();
  round.lastTouch = performance.now();
  setLevel(0);
});
pic.addEventListener('click', () => round && !round.done && speakTarget());

/* ---------- grid and brush controls, for trying out sizes ---------- */

const step = (list, value, by) => list[Math.min(list.length - 1, Math.max(0, list.indexOf(value) + by))];
function setLook(change) {
  Object.assign(look, change);
  try {
    localStorage.setItem('orthie-look', JSON.stringify(look));
  } catch {}
  $('cols').textContent = `${look.cols}×${look.cols * PAD_H}`;
  $('brush').textContent = `${+(look.brush * look.cols).toFixed(1)} px`;
  layout();
}
for (const b of $('look').querySelectorAll('[data-cols]')) b.addEventListener('click', () => setLook({ cols: step(COLS, look.cols, +b.dataset.cols) }));
for (const b of $('look').querySelectorAll('[data-brush]')) b.addEventListener('click', () => setLook({ brush: step(BRUSHES, look.brush, +b.dataset.brush) }));
$('tune').addEventListener('click', () => ($('look').hidden = !$('look').hidden));
setLook({});

new ResizeObserver(layout).observe(pad);
requestAnimationFrame(frame);
