// Speech via the browser's built-in voices; chime synthesised with WebAudio (no files).
let token = 0;
let ctx;

const voice = () => speechSynthesis.getVoices().find((v) => v.lang.replace('_', '-') === 'en-GB') ?? null;

export function stopSpeech() {
  token++;
  if ('speechSynthesis' in window) speechSynthesis.cancel();
}

/** Speak each part in turn with a short pause. Must first be called from a user gesture on iOS. */
export function speak(parts, rate = 0.7) {
  if (!('speechSynthesis' in window)) return;
  stopSpeech();
  const mine = token;
  const next = (i) => {
    if (mine !== token || i >= parts.length) return;
    const u = new SpeechSynthesisUtterance(parts[i]);
    u.lang = 'en-GB';
    u.rate = rate;
    u.pitch = 1.15;
    u.voice = voice();
    u.onend = () => setTimeout(() => next(i + 1), 250);
    speechSynthesis.speak(u);
  };
  next(0);
}

export function unlockAudio() {
  ctx ??= new (window.AudioContext || window.webkitAudioContext)();
  ctx.resume();
}

export function chime() {
  if (!ctx) return;
  [523.3, 659.3, 784, 1046.5, 1318.5].forEach((f, i) => {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    const t = ctx.currentTime + i * 0.11;
    o.type = 'triangle';
    o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.25, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
    o.connect(g).connect(ctx.destination);
    o.start(t);
    o.stop(t + 0.55);
  });
}
