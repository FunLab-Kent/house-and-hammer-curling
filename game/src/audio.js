// Synthesized sound: sliding granite, stone clicks, brush swishes, UI ticks.
// No audio files; everything is WebAudio noise and oscillators.
let ctx = null, master = null, slideGain = null, slideFilter = null, muted = false;

export function initAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = muted ? 0 : 0.9;
  master.connect(ctx.destination);
  // Looping filtered noise = stone on pebbled ice.
  const len = ctx.sampleRate * 2;
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i++) {
    const white = Math.random() * 2 - 1;
    last = last * 0.72 + white * 0.28;
    data[i] = last * 1.6;
  }
  const src = ctx.createBufferSource();
  src.buffer = buffer; src.loop = true;
  slideFilter = ctx.createBiquadFilter();
  slideFilter.type = 'bandpass'; slideFilter.frequency.value = 900; slideFilter.Q.value = 0.6;
  slideGain = ctx.createGain(); slideGain.gain.value = 0;
  src.connect(slideFilter).connect(slideGain).connect(master);
  src.start();
}

export function setSlide(speed, sweeping) {
  if (!ctx) return;
  const target = Math.min(0.34, speed * 0.075) * (sweeping ? 1.5 : 1);
  slideGain.gain.setTargetAtTime(target, ctx.currentTime, 0.08);
  slideFilter.frequency.setTargetAtTime(650 + speed * 260 + (sweeping ? 700 : 0), ctx.currentTime, 0.1);
}

function burst(freq, dur, gain, type = 'bandpass') {
  if (!ctx) return;
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource(); src.buffer = buffer;
  const filter = ctx.createBiquadFilter(); filter.type = type; filter.frequency.value = freq; filter.Q.value = 1.1;
  const g = ctx.createGain(); g.gain.value = gain;
  src.connect(filter).connect(g).connect(master);
  src.start();
}

export function click(impact) {
  if (!ctx) return;
  const v = Math.min(1, impact / 2.4);
  burst(2400 + Math.random() * 500, 0.07, 0.5 * v);
  const osc = ctx.createOscillator(); osc.type = 'sine'; osc.frequency.value = 1180;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.22 * v, ctx.currentTime);
  g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.16);
  osc.connect(g).connect(master); osc.start(); osc.stop(ctx.currentTime + 0.18);
}
export function release() { burst(500, 0.18, 0.18, 'lowpass'); }
export function uiTick() { burst(1600, 0.04, 0.12); }
export function chime(good) {
  if (!ctx) return;
  const notes = good ? [659, 880, 1175] : [392, 330];
  notes.forEach((f, i) => {
    const osc = ctx.createOscillator(); osc.type = 'triangle'; osc.frequency.value = f;
    const g = ctx.createGain();
    const t = ctx.currentTime + i * 0.11;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.16, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.5);
    osc.connect(g).connect(master); osc.start(t); osc.stop(t + 0.55);
  });
}
export function toggleMute() {
  muted = !muted;
  if (master) master.gain.value = muted ? 0 : 0.9;
  return muted;
}
export function isMuted() { return muted; }
