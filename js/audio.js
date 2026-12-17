export class AudioBus {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
    this.started = false;
  }

  ensure() {
    if (this.started) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = new AC();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.45;
    this.master.connect(ctx.destination);

    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    let brown = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      brown = brown * 0.985 + white * 0.015;
      data[i] = brown * 4;
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    this.filter = ctx.createBiquadFilter();
    this.filter.type = "lowpass";
    this.filter.frequency.value = 180;
    this.engineGain = ctx.createGain();
    this.engineGain.gain.value = 0;
    src.connect(this.filter);
    this.filter.connect(this.engineGain);
    this.engineGain.connect(this.master);
    src.start();

    this.osc = ctx.createOscillator();
    this.osc.type = "triangle";
    this.osc.frequency.value = 60;
    this.oscGain = ctx.createGain();
    this.oscGain.gain.value = 0;
    this.osc.connect(this.oscGain);
    this.oscGain.connect(this.master);
    this.osc.start();
    this.noise = buf;
    this.started = true;
  }

  resume() {
    this.ensure();
    if (this.ctx && this.ctx.state === "suspended") this.ctx.resume();
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.master) this.master.gain.value = muted ? 0 : 0.45;
  }

  engine(throttle, boosting, active) {
    if (!this.started) return;
    const t = active ? throttle : 0;
    const now = this.ctx.currentTime;
    this.filter.frequency.setTargetAtTime(120 + t * 460 + (boosting ? 140 : 0), now, 0.08);
    this.engineGain.gain.setTargetAtTime(active ? 0.02 + t * 0.06 : 0, now, 0.1);
    this.osc.frequency.setTargetAtTime(46 + t * 40 + (boosting ? 16 : 0), now, 0.08);
    this.oscGain.gain.setTargetAtTime(active ? 0.01 + t * 0.02 : 0, now, 0.1);
  }

  blip(freq, dur, type, gain) {
    if (!this.started || this.muted) return;
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.value = freq;
    g.gain.setValueAtTime(gain, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
    o.connect(g);
    g.connect(this.master);
    o.start();
    o.stop(ctx.currentTime + dur + 0.02);
  }

  noiseHit(dur, freq, gain) {
    if (!this.started || this.muted) return;
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = freq;
    filter.Q.value = 0.6;
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.master);
    src.start();
    src.stop(ctx.currentTime + dur + 0.02);
  }

  ui() {
    this.blip(520, 0.04, "square", 0.02);
  }

  cannon() {
    this.blip(140, 0.045, "square", 0.035);
    this.noiseHit(0.05, 700, 0.05);
  }

  missile() {
    this.blip(240, 0.16, "sawtooth", 0.03);
    this.noiseHit(0.22, 400, 0.04);
  }

  lock() {
    this.blip(880, 0.04, "square", 0.018);
  }

  locked() {
    this.blip(1320, 0.08, "square", 0.022);
  }

  hit() {
    this.blip(90, 0.07, "square", 0.04);
  }

  explosion() {
    this.noiseHit(0.4, 140, 0.09);
  }

  warning() {
    this.blip(1560, 0.07, "square", 0.028);
  }

  // Original radar-warning tone. level 1 is a slow two-note warble (being painted).
  // level 2 is a faster broken siren (locked, or a missile on the way).
  rwr(level) {
    this.ensure();
    if (!this.started) return;
    const ctx = this.ctx;
    if (!this.rwrGain) {
      this.rwrGain = ctx.createGain();
      this.rwrGain.gain.value = 0;
      this.rwrGain.connect(this.master);
      this.rwrA = ctx.createOscillator();
      this.rwrB = ctx.createOscillator();
      this.rwrA.type = "square";
      this.rwrB.type = "triangle";
      this.rwrA.frequency.value = 480;
      this.rwrB.frequency.value = 710;
      this.rwrA.connect(this.rwrGain);
      this.rwrB.connect(this.rwrGain);
      this.rwrA.start();
      this.rwrB.start();
    }
    const now = ctx.currentTime;
    if (level <= 0 || this.muted) {
      this.rwrGain.gain.setTargetAtTime(0, now, 0.05);
      return;
    }
    if (level === 1) {
      const pulse = 0.5 + 0.5 * Math.sin(now * 7.2);
      const wob = 430 + Math.sin(now * 2.3) * 70 + pulse * 150;
      this.rwrA.frequency.setTargetAtTime(wob, now, 0.04);
      this.rwrB.frequency.setTargetAtTime(wob * 1.41, now, 0.05);
      this.rwrGain.gain.setTargetAtTime(0.01 + pulse * 0.022, now, 0.03);
    } else {
      const step = Math.floor(now * 8.5) % 2;
      this.rwrA.frequency.setTargetAtTime(step ? 390 : 820, now, 0.012);
      this.rwrB.frequency.setTargetAtTime(step ? 910 : 470, now, 0.012);
      this.rwrGain.gain.setTargetAtTime(0.042, now, 0.02);
    }
  }

  chaff() {
    this.noiseHit(0.16, 900, 0.04);
    this.blip(210, 0.05, "square", 0.016);
  }

  flare() {
    this.noiseHit(0.1, 1600, 0.045);
    this.blip(380, 0.06, "square", 0.02);
  }
}
