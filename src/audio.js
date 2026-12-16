// Generated sound effects (no audio files needed).

let ctx = null;
let lastTick = 0;

function ac() {
  if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function beep(freq, dur, type = 'square', vol = 0.06, when = 0) {
  const c = ac();
  const t = c.currentTime + when;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(c.destination);
  o.start(t);
  o.stop(t + dur + 0.02);
}

export const audio = {
  enabled: true,
  tick() {
    if (!this.enabled) return;
    const now = performance.now();
    if (now - lastTick < 35) return;
    lastTick = now;
    beep(1800, 0.025, 'square', 0.035);
  },
  thud() {
    if (!this.enabled) return;
    beep(140, 0.12, 'sine', 0.25);
  },
  win() {
    if (!this.enabled) return;
    [523, 659, 784, 1047].forEach((f, i) => beep(f, 0.18, 'triangle', 0.08, i * 0.09));
  },
};
