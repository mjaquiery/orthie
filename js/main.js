import { GLYPHS } from './glyphs.js';
import { makeTarget, score } from './score.js';
import { WORDS, SOUNDS, NUMBER_WORDS, COUNT_THEMES, BLOCK_COLOURS } from './data.js';
import { speak, stopSpeech, unlockAudio, chime } from './audio.js';

const $ = (id) => document.getElementById(id);
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const [menu, game, pic, word, pad, cv, skip, back, confetti] = ['menu', 'game', 'pic', 'word', 'pad', 'ink', 'skip', 'back', 'confetti'].map($);
const ctx = cv.getContext('2d');

const IDLE_GUIDE = 10; // s without touch before the outline appears
const IDLE_ANIM = 20; // s without touch before the strokes animate
const FADE_AT = 10; // s a mark stays solid
const FADE_LEN = 3; // s it then takes to fade out
const NEXT_MS = 5000;
const INK = '#ff5d8f';

let mode;
let round = null; // current round, null in the menu
let layoutInfo; // { w, h, scale, ox, oy, px, guide }
const pointers = new Map(); // pointerId -> stroke being drawn
let lastEval = 0;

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
  const size = n <= 1 ? 42 : n === 2 ? 30 : n <= 4 ? 24 : n <= 6 ? 20 : 17; // vh
  pic.style.setProperty('--s', size + 'vh');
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
  confetti.replaceChildren();
  const t = chooseTarget();
  buildPicture(t);
  pic.classList.remove('party');
  pad.classList.remove('party');
  word.classList.remove('show');
  word.replaceChildren();
  skip.hidden = true;
  pointers.clear();
  const strokes = GLYPHS[t.ch];
  round = { ...t, target: makeTarget(strokes), ink: [], lastTouch: performance.now(), guideShown: false, guideA: 0, done: false, lvl: 0 };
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
  r.timer = setTimeout(newRound, NEXT_MS);
}

function setLevel(p) {
  const q = Math.round(p * 10) / 10; // steps, so the CSS animation isn't restarted every move
  if (q === round.lvl) return;
  round.lvl = q;
  pic.style.setProperty('--lvl', q);
}

function evaluate() {
  const r = round;
  if (!r || r.done) return;
  lastEval = performance.now();
  const sc = score(r.target, r.ink.map((s) => s.map((p) => [p.x, p.y])));
  setLevel(sc.progress);
  if (sc.done) {
    r.fit = sc.fit;
    celebrate();
  }
}

/* ---------- drawing surface ---------- */

function layout() {
  if (!round) return;
  const { width: w, height: h } = pad.getBoundingClientRect();
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  cv.width = w * dpr;
  cv.height = h * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const { b, size, strokes } = round.target;
  const scale = Math.min((w * 0.7) / Math.max(b.w, 0.01), (h * 0.75) / Math.max(b.h, 0.01));
  const ox = (w - b.w * scale) / 2 - b.minX * scale;
  const oy = (h - b.h * scale) / 2 - b.minY * scale;
  const px = strokes.map((s) => s.map(([x, y]) => [ox + x * scale, oy + y * scale]));
  const inkW = size * scale * 0.09;
  // Hollow outline of the letter, drawn once and faded in as needed.
  const guide = document.createElement('canvas');
  guide.width = w * dpr;
  guide.height = h * dpr;
  const g = guide.getContext('2d');
  g.scale(dpr, dpr);
  g.lineCap = g.lineJoin = 'round';
  const trace = (width, style, op) => {
    g.globalCompositeOperation = op;
    g.lineWidth = width;
    g.strokeStyle = style;
    for (const s of px) {
      g.beginPath();
      s.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
      if (s.length === 1) g.lineTo(s[0][0] + 0.01, s[0][1]);
      g.stroke();
    }
  };
  const gw = size * scale * 0.2;
  trace(gw, '#8e7cc3', 'source-over');
  trace(gw - 12, '#000', 'destination-out');
  trace(gw - 12, 'rgba(142,124,195,.14)', 'source-over');
  layoutInfo = { w, h, scale, ox, oy, px, guide, inkW, gw };
}

function drawPartial(pts, frac) {
  const L = [0];
  for (let i = 1; i < pts.length; i++) L.push(L[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const goal = L[L.length - 1] * frac;
  let head = pts[0];
  ctx.beginPath();
  ctx.moveTo(...head);
  for (let i = 1; i < pts.length; i++) {
    if (L[i] <= goal) ctx.lineTo(...(head = pts[i]));
    else {
      const f = (goal - L[i - 1]) / (L[i] - L[i - 1]);
      ctx.lineTo(...(head = [pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * f, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * f]));
      break;
    }
  }
  ctx.stroke();
  return head;
}

function drawGuideAnimation(t) {
  const { px, gw } = layoutInfo;
  const per = 1.8;
  const tt = t % (px.length * per + 1);
  ctx.strokeStyle = '#ffb703';
  ctx.lineWidth = gw * 0.45;
  let head;
  px.forEach((s, i) => {
    if (tt >= i * per) head = drawPartial(s, Math.min(1, (tt - i * per) / 1.4));
  });
  ctx.fillStyle = '#fb8500';
  ctx.beginPath();
  ctx.arc(head[0], head[1], gw * 0.3, 0, Math.PI * 2);
  ctx.fill();
}

function drawInk(now, fade) {
  const { inkW, w, h, ox, oy, scale } = layoutInfo;
  ctx.lineCap = ctx.lineJoin = 'round';
  ctx.lineWidth = inkW;
  ctx.strokeStyle = ctx.fillStyle = INK;
  const P = (p) => [ox + p.x * scale, oy + p.y * scale];
  for (const s of round.ink) {
    if (s.length === 1) {
      ctx.globalAlpha = fade;
      ctx.beginPath();
      ctx.arc(...P(s[0]), inkW / 2, 0, Math.PI * 2);
      ctx.fill();
    }
    let open = false;
    for (let i = 1; i < s.length; i++) {
      const age = (now - s[i].t) / 1000;
      const a = age < FADE_AT ? 1 : 1 - (age - FADE_AT) / FADE_LEN;
      if (a === 1) {
        if (!open) {
          ctx.globalAlpha = fade;
          ctx.beginPath();
          ctx.moveTo(...P(s[i - 1]));
          open = true;
        }
        ctx.lineTo(...P(s[i]));
      } else {
        if (open) ctx.stroke();
        open = false;
        ctx.globalAlpha = a * fade;
        ctx.beginPath();
        ctx.moveTo(...P(s[i - 1]));
        ctx.lineTo(...P(s[i]));
        ctx.stroke();
      }
    }
    if (open) ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

function drawPerfect(a) {
  const { w, h, gw, ox, oy, scale } = layoutInfo;
  const { m, tx, ty } = round.fit; // draw the perfect letter where, and as big as, the child drew it
  const grad = ctx.createLinearGradient(0, 0, w, h);
  ['#ff5d8f', '#ffb703', '#43d17a', '#3fa7ff', '#a66cff'].forEach((c, i, all) => grad.addColorStop(i / (all.length - 1), c));
  ctx.globalAlpha = a;
  ctx.strokeStyle = grad;
  ctx.lineWidth = gw * 0.55 * m;
  ctx.lineCap = ctx.lineJoin = 'round';
  for (const s of round.target.strokes) {
    ctx.beginPath();
    s.forEach(([x, y], i) => ctx[i ? 'lineTo' : 'moveTo'](ox + (x * m + tx) * scale, oy + (y * m + ty) * scale));
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

let lastFrame = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = (now - lastFrame) / 1000;
  lastFrame = now;
  const r = round;
  if (!r || !layoutInfo) return;
  ctx.clearRect(0, 0, layoutInfo.w, layoutInfo.h);
  if (r.done) {
    const t = (now - r.doneAt) / 1000;
    drawInk(now, Math.max(0, 1 - t / 0.4));
    drawPerfect(Math.min(1, t / 0.4));
    return;
  }
  const active = [...pointers.values()];
  r.ink = r.ink.filter((s) => (s.length && now - s[s.length - 1].t < (FADE_AT + FADE_LEN) * 1000) || active.includes(s));
  const idle = pointers.size ? 0 : (now - r.lastTouch) / 1000;
  if (idle >= IDLE_GUIDE) r.guideShown = true;
  r.guideA = r.guideShown ? Math.min(1, r.guideA + dt / 1.5) : 0;
  ctx.globalAlpha = r.guideA;
  ctx.drawImage(layoutInfo.guide, 0, 0, layoutInfo.w, layoutInfo.h);
  ctx.globalAlpha = 1;
  if (r.guideShown && idle >= IDLE_ANIM) drawGuideAnimation(idle - IDLE_ANIM);
  drawInk(now, 1);
}

/* ---------- input ---------- */

function addPoint(e, stroke) {
  const rect = cv.getBoundingClientRect();
  const { ox, oy, scale } = layoutInfo;
  stroke.push({ x: (e.clientX - rect.left - ox) / scale, y: (e.clientY - rect.top - oy) / scale, t: performance.now() });
}

cv.addEventListener('pointerdown', (e) => {
  if (!round || round.done) return;
  cv.setPointerCapture(e.pointerId);
  const s = [];
  pointers.set(e.pointerId, s);
  round.ink.push(s);
  addPoint(e, s);
  round.lastTouch = performance.now();
});
cv.addEventListener('pointermove', (e) => {
  const s = pointers.get(e.pointerId);
  if (!s) return;
  for (const ev of e.getCoalescedEvents?.() ?? [e]) addPoint(ev, s);
  round.lastTouch = performance.now();
  if (performance.now() - lastEval > 250) evaluate();
});
const lift = (e) => {
  if (!pointers.delete(e.pointerId) || !round) return;
  round.lastTouch = performance.now();
  evaluate();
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
  round = null;
  stopSpeech();
  confetti.replaceChildren();
  game.hidden = back.hidden = true;
  menu.hidden = false;
}

for (const b of menu.querySelectorAll('[data-mode]')) b.addEventListener('click', () => start(b.dataset.mode));
back.addEventListener('click', toMenu);
skip.addEventListener('click', newRound);
pic.addEventListener('click', () => round && !round.done && speakTarget());
new ResizeObserver(layout).observe(pad);
requestAnimationFrame(frame);
