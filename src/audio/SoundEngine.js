// Procedural Web Audio synthesizer: no audio files, zero loading time.
// Every gunshot is built from four layers: a sharp transient crack, a filtered
// noise body, a low "thump" sweep and a short room reverb tail. It is mixed once per gun
// when the game starts; a shot then only plays the finished sound.

// crack/body: filter cutoff (Hz); body/thump/tail: decay (s); gain: layer level
const GUN_SOUNDS = {
  ak47:    { crack: 4200, body: 1700, bodyDur: 0.24, thump: [150, 42], thumpDur: 0.2,  gain: 1.0,  tail: 0.32 },
  vandal:  { crack: 4800, body: 1900, bodyDur: 0.22, thump: [160, 46], thumpDur: 0.18, gain: 0.95, tail: 0.3 },
  m4a1:    { crack: 2600, body: 1100, bodyDur: 0.12, thump: [120, 50], thumpDur: 0.1,  gain: 0.55, tail: 0.1, suppressed: true },
  phantom: { crack: 3000, body: 1300, bodyDur: 0.11, thump: [130, 55], thumpDur: 0.09, gain: 0.55, tail: 0.1, suppressed: true },
  mp9:     { crack: 5200, body: 2600, bodyDur: 0.1,  thump: [210, 70], thumpDur: 0.08, gain: 0.7,  tail: 0.2 },
  spectre: { crack: 2900, body: 1500, bodyDur: 0.09, thump: [165, 62], thumpDur: 0.07, gain: 0.5,  tail: 0.09, suppressed: true },
  sheriff: { crack: 4300, body: 1250, bodyDur: 0.36, thump: [105, 30], thumpDur: 0.34, gain: 1.2,  tail: 0.6 },
  glock:   { crack: 4600, body: 2200, bodyDur: 0.12, thump: [185, 60], thumpDur: 0.1,  gain: 0.7,  tail: 0.22 },
  usps:    { crack: 2400, body: 1000, bodyDur: 0.09, thump: [140, 55], thumpDur: 0.08, gain: 0.45, tail: 0.08, suppressed: true },
  deagle:  { crack: 3800, body: 1400, bodyDur: 0.32, thump: [115, 34], thumpDur: 0.3,  gain: 1.15, tail: 0.5 },
  awp:     { crack: 3200, body: 1200, bodyDur: 0.5,  thump: [95, 26],  thumpDur: 0.5,  gain: 1.3,  tail: 0.9, bolt: true }
};

// Casino and game room sounds repeat all the time, so they stay well below the guns
const CASINO_VOLUME = 0.35;

// Volume, side and dullness of a sound: half as loud at `near` metres, then quickly less; far away and
// behind walls the high notes get lost first
export function placeSound(ears, pos, near, behind = false) {
  const x = pos.x - ears.x, y = pos.y - ears.y, z = pos.z - ears.z, far = Math.hypot(x, y, z), flat = Math.hypot(x, z) || 1;
  const right = (x * Math.cos(ears.yaw) - z * Math.sin(ears.yaw)) / flat, front = (-x * Math.sin(ears.yaw) - z * Math.cos(ears.yaw)) / flat;
  const close = Math.min(1, far / 2); // right next to you it comes from everywhere
  return {
    volume: (behind ? 0.6 : 1) / (1 + (far / near) ** 1.5),
    pan: right * 0.85 * close,
    freq: Math.max(500, Math.min(behind ? 1300 : 20000, 20000 / (1 + (far / near) * 1.2) * (front < 0 ? 1 + front * 0.35 * close : 1)))
  };
}

class SoundEngine {
  constructor() {
    this.ears = { x: 0, y: 0, z: 0, yaw: 0 };
    this.out = null;
    this.ctx = null;
    this.isMuted = false;
    this.masterVolume = 0.7;
    this.sfxVolume = 0.8;
    this.hitSoundType = 'bell'; // bell, ding, metallic, pop
  }

  init() {
    if (this.ctx) return;
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    this.ctx = new AudioContextClass();
    const ctx = this.ctx;

    this.masterGain = ctx.createGain();
    this.sfxGain = ctx.createGain();
    this.uiGain = ctx.createGain();

    // Gentle limiter so stacked full-auto shots never clip
    this.limiter = ctx.createDynamicsCompressor();
    this.limiter.threshold.value = -8;
    this.limiter.ratio.value = 6;

    this.sfxGain.connect(this.masterGain);
    this.uiGain.connect(this.masterGain);
    this.masterGain.connect(this.limiter);
    this.limiter.connect(ctx.destination);

    // Shared 1s white-noise buffer (read from random offsets, never re-allocated)
    const len = ctx.sampleRate;
    this.noiseBuffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = this.noiseBuffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;

    // Small-room reverb: a generated stereo impulse response
    const irLen = Math.floor(ctx.sampleRate * 1.1);
    this.room = ctx.createBuffer(2, irLen, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = this.room.getChannelData(ch);
      for (let i = 0; i < irLen; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / irLen, 3.2);
    }

    this.distortion = this.makeDistortionCurve(12);
    this.updateVolumes();
    this.shots = {};
    for (const [gun, p] of Object.entries(GUN_SOUNDS)) this.mixGunshot(p).then(sound => { this.shots[gun] = sound; });
  }

  ensureContext() {
    if (!this.ctx) this.init();
    if (this.ctx.state === 'suspended') this.ctx.resume();
  }

  updateVolumes() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.masterGain.gain.setValueAtTime(this.isMuted ? 0 : this.masterVolume, t);
    this.sfxGain.gain.setValueAtTime(this.sfxVolume, t);
    this.uiGain.gain.setValueAtTime(0.5, t);
  }

  toggleMute() {
    return this.setMuted(!this.isMuted);
  }

  setMuted(muted) {
    this.ensureContext();
    this.isMuted = !!muted;
    this.updateVolumes();
    return this.isMuted;
  }

  // ---------- where a sound comes from ----------
  // Ears of the player: set every frame
  listen(x, y, z, yaw) { Object.assign(this.ears, { x, y, z, yaw }); }

  // Plays a sound somewhere in the world. near = distance at which it is half as loud, behind = a wall is in between
  playAt(pos, near, behind, play) {
    const p = placeSound(this.ears, pos, near, behind);
    if (p.volume < 0.02) return;
    this.ensureContext();
    const ctx = this.ctx, g = ctx.createGain(), dull = ctx.createBiquadFilter(), side = ctx.createStereoPanner();
    g.gain.value = p.volume; dull.type = 'lowpass'; dull.Q.value = 0.3; dull.frequency.value = p.freq; side.pan.value = p.pan;
    g.connect(dull).connect(side).connect(this.sfxGain);
    this.out = g; // everything play() makes goes through here
    try { play(); } finally { this.out = null; }
  }

  playStep(landing = false) {
    this.ensureContext();
    const t = this.ctx.currentTime, k = landing ? 1.5 : 0.85 + Math.random() * 0.3;
    this.noise(t, 0.09 * k, { freq: 420 * (0.9 + Math.random() * 0.3), freqEnd: 130, gain: 0.75 * k });
    this.noise(t + 0.012, 0.04, { type: 'bandpass', freq: 1700 + Math.random() * 500, q: 0.8, gain: 0.16 * k });
    this.tone(t, 0.07, { f0: 105, f1: 48, gain: 0.32 * k });
  }

  // ---------- building blocks ----------

  // Filtered noise burst with exponential decay
  noise(t, dur, { type = 'lowpass', freq = 1000, freqEnd = null, q = 0.7, gain = 1, dest = this.out || this.sfxGain } = {}) {
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.Q.value = q;
    filter.frequency.setValueAtTime(freq, t);
    if (freqEnd) filter.frequency.exponentialRampToValueAtTime(freqEnd, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filter);
    filter.connect(g);
    g.connect(dest);
    src.start(t, Math.random() * 0.5, dur + 0.05);
  }

  // Oscillator sweep f0 -> f1 with exponential decay
  tone(t, dur, { type = 'sine', f0 = 440, f1 = null, gain = 0.3, dest = this.out || this.sfxGain, drive = false } = {}) {
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(f0, t);
    if (f1) osc.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g);
    if (drive) {
      const shaper = ctx.createWaveShaper();
      shaper.curve = this.distortion;
      g.connect(shaper);
      shaper.connect(dest);
    } else {
      g.connect(dest);
    }
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  // ---------- weapons ----------

  // The whole shot as one finished stereo sound
  mixGunshot(p) {
    const rate = this.ctx.sampleRate;
    const ctx = new OfflineAudioContext(2, Math.ceil(rate * (Math.max(p.bodyDur, p.thumpDur) + 1.15)), rate);
    const mix = Object.assign(Object.create(this), { ctx }); // same building blocks, other output

    // Dry to the output, wet through the reverb
    const bus = ctx.createGain(), send = ctx.createGain(), reverb = ctx.createConvolver();
    bus.gain.value = p.gain;
    send.gain.value = p.tail;
    reverb.buffer = this.room;
    bus.connect(ctx.destination);
    bus.connect(send).connect(reverb).connect(ctx.destination);

    // 1. Transient crack (supersonic snap / suppressor pop)
    mix.noise(0, p.suppressed ? 0.025 : 0.04, { type: 'highpass', freq: p.crack, gain: p.suppressed ? 0.5 : 1.1, dest: bus });
    // 2. Body (muzzle blast)
    mix.noise(0, p.bodyDur, { type: p.suppressed ? 'bandpass' : 'lowpass', freq: p.body, freqEnd: 150, q: p.suppressed ? 1.4 : 0.7, gain: 0.9, dest: bus });
    // 3. Low thump (chest punch)
    mix.tone(0, p.thumpDur, { f0: p.thump[0], f1: p.thump[1], gain: p.suppressed ? 0.45 : 0.85, dest: bus, drive: !p.suppressed });
    // 4. Mechanical action click
    mix.tone(0.012, 0.03, { type: 'square', f0: 2400, f1: 1200, gain: 0.06, dest: bus });
    return ctx.startRendering();
  }

  // volume / pan are for other players' shots online
  playGunshot(gunType = 'ak47') {
    this.ensureContext();
    const gun = GUN_SOUNDS[gunType] ? gunType : 'ak47', ctx = this.ctx;
    if (!this.shots[gun]) return; // still being mixed: only in the first moment after the start
    const src = ctx.createBufferSource();
    src.buffer = this.shots[gun];
    src.playbackRate.value = 1 + (Math.random() - 0.5) * 0.08; // per-shot pitch variance
    src.connect(this.out || this.sfxGain);
    src.start();

    if (GUN_SOUNDS[gun].bolt && !this.out) this.playBolt(ctx.currentTime + 0.55);
  }

  playBolt(t = this.ctx.currentTime) {
    this.tone(t, 0.06, { type: 'square', f0: 1700, f1: 900, gain: 0.09 });
    this.noise(t, 0.08, { type: 'bandpass', freq: 3000, q: 2, gain: 0.25 });
    this.tone(t + 0.18, 0.05, { type: 'square', f0: 1300, f1: 1900, gain: 0.08 });
    this.noise(t + 0.18, 0.07, { type: 'bandpass', freq: 3500, q: 2, gain: 0.22 });
  }

  // Magazine out -> magazine in -> charging handle, scaled to the reload time
  // Mine can be cut off: another gun in the hand means nobody changes the magazine any more
  playReload(duration = 2, revolver = false) {
    this.ensureContext();
    if (this.out) return this.reloadSounds(duration, revolver); // somebody else's
    this.stopReload();
    this.out = this.reloading = this.ctx.createGain();
    this.out.connect(this.sfxGain);
    try { this.reloadSounds(duration, revolver); } finally { this.out = null; }
  }
  stopReload() { this.reloading?.gain.setTargetAtTime(0, this.ctx.currentTime, 0.015); this.reloading = null; }

  reloadSounds(duration, revolver) {
    const t = this.ctx.currentTime;
    const click = (at, freq, gain) => {
      this.noise(at, 0.06, { type: 'bandpass', freq, q: 3, gain });
      this.tone(at, 0.04, { type: 'square', f0: freq * 0.6, f1: freq * 0.4, gain: gain * 0.15 });
    };
    if (revolver) { // cylinder out, empty cases fall, six rounds in at once, cylinder back
      click(t + duration * 0.12, 2300, 0.4);
      for (let i = 0; i < 6; i++) this.tone(t + duration * 0.36 + i * 0.035 + Math.random() * 0.02, 0.07, { type: 'triangle', f0: 3400 + (i * 397) % 900, gain: 0.05 });
      click(t + duration * 0.6, 1500, 0.45); click(t + duration * 0.66, 2000, 0.25);
      for (let i = 0; i < 5; i++) click(t + duration * 0.74 + i * 0.028, 2700, 0.13); // it spins
      return click(t + duration * 0.84, 1700, 0.6);
    }
    click(t + duration * 0.12, 1800, 0.35); // mag release
    this.noise(t + duration * 0.2, 0.12, { freq: 600, gain: 0.25 }); // mag slide out
    click(t + duration * 0.62, 1400, 0.45); // mag seated
    click(t + duration * 0.82, 2600, 0.35); // charging handle back
    click(t + duration * 0.9, 2200, 0.4);   // ... and forward
  }

  playPush() {
    this.ensureContext();
    const t = this.ctx.currentTime;
    this.noise(t, 0.16, { type: 'bandpass', freq: 500, freqEnd: 1600, q: 0.7, gain: 0.35 });
    this.tone(t + 0.03, 0.12, { type: 'sine', f0: 170, f1: 60, gain: 0.4 });
  }

  // A zombie: a hoarse voice that slides down. bite: short and angry
  playZombie(bite = false) {
    this.ensureContext();
    const t = this.ctx.currentTime, long = bite ? 0.32 : 0.7 + Math.random() * 0.5, f = (bite ? 150 : 88) * (0.85 + Math.random() * 0.35);
    this.tone(t, long, { type: 'sawtooth', f0: f, f1: f * 0.62, gain: bite ? 0.2 : 0.13, drive: true });
    this.tone(t, long, { type: 'square', f0: f * 1.03 + 9, f1: f * 0.6, gain: 0.05 });
    this.noise(t, long, { type: 'bandpass', freq: bite ? 1100 : 620, freqEnd: 260, q: 2.2, gain: bite ? 0.5 : 0.3 });
  }

  // Kill effects that are heard: a dull bang, and what glitters after it
  playBoom(id) {
    this.ensureContext();
    const t = this.ctx.currentTime + (id === 'b_firework' ? 0.3 : id === 'b_nova' ? 0.25 : 0);
    this.noise(t, 0.4, { freq: 1500, freqEnd: 90, gain: 0.5 });
    this.tone(t, 0.35, { f0: 130, f1: 38, gain: 0.45 });
    this.noise(t + 0.05, id === 'b_bolt' ? 0.7 : 0.5, { type: 'highpass', freq: id === 'b_bolt' ? 900 : 4200, gain: id === 'b_bolt' ? 0.12 : 0.09 });
  }

  playKnife(what) {
    this.ensureContext();
    const t = this.ctx.currentTime;
    const air = (at, dur, freq, freqEnd, gain) => this.noise(t + at, dur, { type: 'bandpass', freq, freqEnd, q: 1.1, gain });
    const metal = (at, freq, dur, gain) => { this.tone(t + at, dur, { type: 'triangle', f0: freq, f1: freq * 0.985, gain }); this.tone(t + at, dur * 0.7, { f0: freq * 1.51, gain: gain * 0.5 }); };
    switch (what) {
      case 'swing': case 'swish': air(0, 0.15, 900, 3400, what === 'swing' ? 0.34 : 0.2); break;
      case 'stab': air(0.1, 0.2, 500, 2200, 0.42); break;
      case 'spin': air(0, 0.17, 1500, 2600, 0.11); break;
      case 'cloth': air(0, 0.16, 700, 450, 0.1); break;
      case 'draw': air(0, 0.18, 2600, 6200, 0.16); metal(0.05, 3900, 0.32, 0.035); break;
      case 'ring': metal(0, 3300, 0.8, 0.03); break;
      case 'click': air(0, 0.03, 4200, 3600, 0.28); metal(0, 2900, 0.05, 0.05); break;
      case 'clack': air(0, 0.05, 2600, 1800, 0.36); metal(0, 1900, 0.08, 0.07); break;
      case 'snap': air(0, 0.035, 3400, 2400, 0.4); metal(0.01, 2500, 0.14, 0.07); break;
      case 'catch': air(0, 0.06, 420, 260, 0.36); break;
      case 'flesh': air(0, 0.1, 700, 240, 0.7); this.tone(t, 0.12, { f0: 150, f1: 55, gain: 0.45 }); break;
      case 'wall': air(0, 0.05, 3000, 1800, 0.35); metal(0, 2700, 0.22, 0.09); break;
    }
  }

  playDryFire() {
    this.ensureContext();
    this.tone(this.ctx.currentTime, 0.03, { type: 'square', f0: 2200, f1: 1500, gain: 0.08 });
  }

  // ---------- feedback ----------

  playHitSound(isCrit = false) {
    this.ensureContext();
    const t = this.ctx.currentTime;

    if (this.hitSoundType === 'bell' || isCrit) {
      const freq = isCrit ? 1480 : 1046.5;
      this.tone(t, 0.22, { f0: freq, f1: freq * 0.9, gain: 0.45 });
      this.tone(t, 0.15, { type: 'triangle', f0: freq * 2, gain: 0.2 });
    } else if (this.hitSoundType === 'ding') {
      this.tone(t, 0.15, { f0: 880, f1: 1760, gain: 0.4 });
    } else if (this.hitSoundType === 'metallic') {
      this.noise(t, 0.12, { type: 'bandpass', freq: 2400, q: 12, gain: 0.9 });
      this.tone(t, 0.12, { type: 'triangle', f0: 2400, f1: 1800, gain: 0.15 });
    } else {
      this.tone(t, 0.09, { f0: 600, f1: 200, gain: 0.5 });
    }
  }

  playMissSound() {
    this.ensureContext();
    this.tone(this.ctx.currentTime, 0.12, { f0: 1400, f1: 300, gain: 0.08 });
  }

  playTrackingTick(isCrit = false) {
    this.ensureContext();
    const f = isCrit ? 1760 : 1320;
    this.tone(this.ctx.currentTime, 0.05, { type: isCrit ? 'triangle' : 'sine', f0: f, f1: f * 1.1, gain: isCrit ? 0.12 : 0.06 });
  }

  playCountdown() {
    this.ensureContext();
    this.tone(this.ctx.currentTime, 0.18, { f0: 523.25, gain: 0.3, dest: this.uiGain });
  }

  playCountdownStart() {
    this.ensureContext();
    this.tone(this.ctx.currentTime, 0.4, { f0: 1046.5, gain: 0.45, dest: this.uiGain });
  }

  playGameOver() {
    this.ensureContext();
    const t = this.ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
      this.tone(t + i * 0.12, 0.3, { type: 'triangle', f0: f, gain: 0.3, dest: this.uiGain });
    });
  }

  // Casino: chip, card, tick, reel, win, big, lose
  playCasino(what, volume = 1) {
    this.ensureContext();
    const t = this.ctx.currentTime, v = volume * CASINO_VOLUME;
    if (what === 'chip') for (const d of [0, 0.05]) { this.tone(t + d, 0.06, { type: 'triangle', f0: 3200 + d * 9000, f1: 2300, gain: 0.16 * v }); this.noise(t + d, 0.03, { type: 'highpass', freq: 4000, gain: 0.14 * v }); }
    else if (what === 'card') this.noise(t, 0.09, { type: 'bandpass', freq: 2600, freqEnd: 900, q: 0.8, gain: 0.5 * v });
    else if (what === 'tick') this.tone(t, 0.025, { type: 'square', f0: 1900, f1: 1300, gain: 0.05 * v });
    else if (what === 'reel') { this.tone(t, 0.09, { type: 'triangle', f0: 190, f1: 110, gain: 0.4 * v }); this.noise(t, 0.05, { freq: 1500, gain: 0.35 * v }); }
    else if (what === 'boom') { this.noise(t, 0.5, { freq: 900, freqEnd: 90, gain: 0.8 * v }); this.tone(t, 0.4, { f0: 120, f1: 35, gain: 0.5 * v }); }
    else if (what === 'bounce') { this.tone(t, 0.12, { f0: 150, f1: 70, gain: 0.55 * v }); this.noise(t, 0.04, { freq: 700, gain: 0.3 * v }); }
    else if (what === 'rim') { this.tone(t, 0.22, { type: 'triangle', f0: 420, f1: 390, gain: 0.3 * v }); this.tone(t, 0.12, { type: 'square', f0: 1130, gain: 0.05 * v }); }
    else if (what === 'net') this.noise(t, 0.26, { type: 'bandpass', freq: 5200, freqEnd: 2200, q: 0.8, gain: 0.55 * v });
    else if (what === 'whoosh') this.noise(t, 0.2, { type: 'bandpass', freq: 500, freqEnd: 1500, q: 0.9, gain: 0.35 * v });
    else if (what === 'dart') { this.noise(t, 0.05, { freq: 1500, gain: 0.8 * v }); this.tone(t, 0.09, { type: 'triangle', f0: 260, f1: 120, gain: 0.5 * v }); }
    else if (what === 'roll') this.noise(t, 1.7, { freq: 190, freqEnd: 330, gain: 0.75 * v });
    else if (what === 'pins') for (let i = 0; i < 9; i++) { const d = i * i * 0.011; this.tone(t + d, 0.09, { type: 'triangle', f0: 900 + (i * 397) % 700, f1: 500, gain: 0.26 * v }); this.noise(t + d, 0.06, { type: 'bandpass', freq: 1700 + (i * 531) % 1300, q: 1.2, gain: 0.4 * v }); }
    else if (what === 'knock') { this.tone(t, 0.05, { type: 'triangle', f0: 900, f1: 480, gain: 0.32 * v }); this.noise(t, 0.03, { type: 'highpass', freq: 2200, gain: 0.2 * v }); }
    else if (what === 'goal') { this.noise(t, 0.14, { freq: 900, gain: 0.5 * v }); [523, 659, 784, 1047].forEach((f, i) => this.tone(t + 0.1 + i * 0.07, 0.22, { type: 'square', f0: f, gain: 0.07 * v })); }
    else if (what === 'door') { this.tone(t, 0.5, { type: 'triangle', f0: 90, f1: 130, gain: 0.22 * v }); this.noise(t, 0.35, { freq: 500, freqEnd: 250, gain: 0.25 * v }); [523, 784].forEach((f, i) => this.tone(t + 0.12 + i * 0.12, 0.6, { type: 'triangle', f0: f, gain: 0.09 * v })); }
    else if (what === 'slide') { this.noise(t, 0.4, { type: 'bandpass', freq: 900, freqEnd: 2400, q: 0.8, gain: 0.3 * v }); [880, 1319].forEach((f, i) => this.tone(t + i * 0.09, 0.14, { type: 'square', f0: f, gain: 0.05 * v })); }
    else if (what === 'lose') [392, 330, 262].forEach((f, i) => this.tone(t + i * 0.11, 0.2, { type: 'triangle', f0: f, gain: 0.14 * v }));
    else (what === 'big' ? [523, 659, 784, 1047, 1319, 1568, 2093] : [784, 1047, 1319]).forEach((f, i) => { this.tone(t + i * 0.08, 0.32, { type: 'triangle', f0: f, gain: 0.24 * v }); this.tone(t + i * 0.08, 0.2, { f0: f * 2, gain: 0.08 * v }); });
  }

  // Air rushing past while surfing: k = 0 (silent) to 1, near: on a ramp it hisses a little
  wind(k, near = false) {
    k = Math.round(Math.max(0, Math.min(1, k)) * 40) / 40;
    if (k === (this.windAt || 0) && near === !!this.windNear || (!this.air && !k)) return;
    this.windAt = k; this.windNear = near;
    this.ensureContext();
    const ctx = this.ctx, t = ctx.currentTime;
    if (!this.air) {
      const gain = ctx.createGain(), tone = ctx.createBiquadFilter();
      gain.gain.value = 0; tone.type = 'lowpass'; tone.Q.value = 0.4;
      tone.connect(gain).connect(this.sfxGain);
      const src = [0.63, 0.87].map(rate => { const s = ctx.createBufferSource(); s.buffer = this.noiseBuffer; s.loop = true; s.playbackRate.value = rate; s.connect(tone); s.start(); return s; }); // two speeds: nobody hears it repeat
      this.air = { gain, tone, src };
    }
    this.air.gain.gain.setTargetAtTime(k * 0.16, t, 0.12);
    this.air.tone.frequency.setTargetAtTime(250 + k * 900 + (near ? 350 : 0), t, 0.08);
    if (!k) { const { src } = this.air; this.air = null; for (const s of src) s.stop(t + 0.8); }
  }

  playUIClick() {
    this.ensureContext();
    this.tone(this.ctx.currentTime, 0.05, { f0: 1200, gain: 0.12, dest: this.uiGain });
  }

  makeDistortionCurve(k) {
    const n = 2048;
    const curve = new Float32Array(n);
    const deg = Math.PI / 180;
    for (let i = 0; i < n; i++) {
      const x = (i * 2) / n - 1;
      curve[i] = ((3 + k) * x * 20 * deg) / (Math.PI + k * Math.abs(x));
    }
    return curve;
  }
}

export const soundManager = new SoundEngine();
