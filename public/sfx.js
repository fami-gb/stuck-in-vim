// Tiny synth sound effects with Web Audio: no audio files to load.
let ctx = null;
export const sfx = { on: true };

function tone(freq, start, dur, { type = 'square', vol = 0.06, to } = {}) {
  if (!sfx.on) return;
  // AudioContext must be created after a user gesture; the first keydown is one.
  ctx ||= new (window.AudioContext || window.webkitAudioContext)();
  const t = ctx.currentTime + start;
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(ctx.destination);
  o.start(t);
  o.stop(t + dur);
}

// dist = cells travelled: short steps tick, long jumps swoosh up.
export const playMove = dist => (dist <= 1
  ? tone(660, 0, 0.03, { type: 'triangle', vol: 0.05 })
  : tone(300, 0, 0.09 + Math.min(dist, 30) * 0.004, { type: 'triangle', vol: 0.06, to: 300 + Math.min(dist, 30) * 40 }));
export const playGem = n => { const f = 880 * 2 ** (n / 12); tone(f, 0, 0.08); tone(f * 1.5, 0.07, 0.14); };
export const playBump = () => tone(110, 0, 0.12, { type: 'sawtooth', vol: 0.05, to: 70 });
export const playUndo = () => tone(500, 0, 0.07, { type: 'triangle', vol: 0.05, to: 250 });
export const playClear = () => [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.09, i === 3 ? 0.4 : 0.12, { vol: 0.07 }));
export const playEnding = () => [392, 523, 659, 784, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.13, i === 6 ? 0.8 : 0.16, { type: 'triangle', vol: 0.08 }));
