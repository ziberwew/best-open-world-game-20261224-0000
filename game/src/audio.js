// audio.js — fully synthesized WebAudio: harbour pad chords, wave noise,
// footsteps, bells, chimes and quest fanfares. No audio files, no network.
// One job: sound. Starts only after the first real input (autoplay rules).

export function createAudioEngine() {
  let ctx = null, master = null, padTimer = 0, chordIdx = 0;
  const CHORDS = [[220, 261.6, 329.6], [174.6, 220, 261.6], [196, 246.9, 293.7], [164.8, 196, 246.9]];

  function ensureStarted() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      master = ctx.createGain();
      master.gain.value = 0.5;
      master.connect(ctx.destination);
      startWaves();
    } catch { ctx = null; }
  }
  function tone(freq, dur, type = 'sine', gain = 0.12, when = 0, glideTo = null) {
    if (!ctx) return;
    const t = ctx.currentTime + when;
    const osc = ctx.createOscillator(), g = ctx.createGain();
    osc.type = type; osc.frequency.setValueAtTime(freq, t);
    if (glideTo) osc.frequency.exponentialRampToValueAtTime(glideTo, t + dur);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g).connect(master);
    osc.start(t); osc.stop(t + dur + 0.05);
  }
  function startWaves() {
    const len = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) { const white = Math.random() * 2 - 1; last = (last + 0.02 * white) / 1.02; data[i] = last * 3.2; }
    const src = ctx.createBufferSource(); src.buffer = buffer; src.loop = true;
    const filter = ctx.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = 420;
    const g = ctx.createGain(); g.gain.value = 0.05;
    const lfo = ctx.createOscillator(); lfo.frequency.value = 0.09;
    const lfoGain = ctx.createGain(); lfoGain.gain.value = 0.025;
    lfo.connect(lfoGain).connect(g.gain);
    src.connect(filter).connect(g).connect(master);
    src.start(); lfo.start();
  }
  return {
    ensureStarted,
    update(dt, nearWater) {
      if (!ctx) return;
      padTimer -= dt;
      if (padTimer <= 0) {
        padTimer = 6;
        for (const f of CHORDS[chordIdx++ % CHORDS.length]) tone(f, 6.5, 'triangle', nearWater ? 0.035 : 0.022);
      }
    },
    step(onRoad) { tone(onRoad ? 140 : 105, 0.09, 'triangle', 0.035, 0, 70); },
    splash() { tone(520, 0.22, 'sine', 0.05, 0, 180); },
    chime() { tone(880, 0.5, 'sine', 0.1); tone(1318, 0.7, 'sine', 0.07, 0.09); },
    bell() { tone(659, 1.6, 'sine', 0.14); tone(988, 1.2, 'sine', 0.06); tone(1318, 0.8, 'sine', 0.04, 0.02); },
    bikeBell() { tone(1568, 0.35, 'sine', 0.09); tone(2093, 0.3, 'sine', 0.05, 0.07); },
    stamp() { tone(523, 0.3, 'triangle', 0.1); tone(659, 0.3, 'triangle', 0.1, 0.1); tone(784, 0.55, 'triangle', 0.11, 0.2); },
    fanfare() { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.7, 'triangle', 0.12, i * 0.13)); },
    talk() { tone(440, 0.12, 'sine', 0.05, 0, 554); },
  };
}
