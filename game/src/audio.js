// Ashen Grid — procedural WebAudio: soft plucked-lantern music and battle SFX.
// No audio files, no network: every sound is synthesised in the browser.

let ctx = null;
let enabled = true;
let musicTimer = null;
let step = 0;

const SCALE = [220, 261.63, 293.66, 329.63, 392, 440, 523.25, 587.33];
const MELODY = [0, 2, 4, 3, 2, 1, 2, 4, 5, 4, 2, 1, 0, -1, 1, 2];

function ensureCtx() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq, dur, type = 'sine', gain = 0.12, slideTo = null, delay = 0) {
  if (!enabled) return;
  const ac = ensureCtx();
  if (!ac) return;
  const t0 = ac.currentTime + delay;
  const osc = ac.createOscillator();
  const g = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  g.gain.setValueAtTime(0, t0);
  g.gain.linearRampToValueAtTime(gain, t0 + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(ac.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

function noise(dur, gain = 0.1, delay = 0) {
  if (!enabled) return;
  const ac = ensureCtx();
  if (!ac) return;
  const t0 = ac.currentTime + delay;
  const buffer = ac.createBuffer(1, ac.sampleRate * dur, ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
  const src = ac.createBufferSource();
  src.buffer = buffer;
  const filter = ac.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 1400;
  const g = ac.createGain();
  g.gain.value = gain;
  src.connect(filter).connect(g).connect(ac.destination);
  src.start(t0);
}

export const sfx = {
  select() { tone(660, 0.09, 'triangle', 0.07); },
  move() { tone(330, 0.12, 'sine', 0.05, 392); },
  hit() { noise(0.16, 0.16); tone(140, 0.18, 'square', 0.06, 80); },
  crit() { noise(0.22, 0.2); tone(880, 0.25, 'sawtooth', 0.07, 220); },
  miss() { noise(0.12, 0.05); tone(520, 0.14, 'sine', 0.04, 760); },
  heal() { [523, 659, 784].forEach((f, i) => tone(f, 0.3, 'sine', 0.07, null, i * 0.09)); },
  fire() { noise(0.4, 0.18); tone(180, 0.4, 'sawtooth', 0.05, 60); },
  death() { tone(392, 0.5, 'triangle', 0.1, 98); },
  turn() { tone(440, 0.16, 'triangle', 0.08); tone(587, 0.22, 'triangle', 0.08, null, 0.12); },
  victory() { [440, 554, 659, 880].forEach((f, i) => tone(f, 0.45, 'triangle', 0.1, null, i * 0.14)); },
  defeat() { [330, 294, 247, 196].forEach((f, i) => tone(f, 0.5, 'triangle', 0.1, null, i * 0.18)); },
};

export function startMusic() {
  if (musicTimer || !enabled) return;
  const tick = () => {
    if (!enabled) return;
    const note = MELODY[step % MELODY.length];
    if (note >= 0) tone(SCALE[note], 0.9, 'triangle', 0.035);
    if (step % 8 === 0) tone(110, 1.8, 'sine', 0.05);
    if (step % 8 === 4) tone(164.81, 1.8, 'sine', 0.035);
    step++;
  };
  tick();
  musicTimer = setInterval(tick, 460);
}

export function setSound(on) {
  enabled = on;
  if (!on && musicTimer) { clearInterval(musicTimer); musicTimer = null; }
  if (on) startMusic();
  return enabled;
}
export const soundOn = () => enabled;
