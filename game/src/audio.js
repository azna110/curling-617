// Procedural rink audio: stone rumble, granite clacks, brush swishes and a
// soft aurora pad. Everything is synthesised; no audio files are loaded.

export class RinkAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.slideGain = null;
    this.sweepGain = null;
    this.padTimer = 0;
  }

  ensure() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(this.ctx.destination);
    this.slideGain = this.noiseLoop(320, 0.0);
    this.sweepGain = this.noiseLoop(2400, 0.0);
    this.startPad();
  }

  noiseLoop(freq, gain) {
    const ctx = this.ctx;
    const len = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.04 * white) / 1.04;
      data[i] = last * 3.2;
    }
    const src = ctx.createBufferSource();
    src.buffer = buffer; src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass'; filter.frequency.value = freq; filter.Q.value = 0.7;
    const g = ctx.createGain(); g.gain.value = gain;
    src.connect(filter).connect(g).connect(this.master);
    src.start();
    return g;
  }

  startPad() {
    const chords = [[220, 261.6, 329.6], [196, 246.9, 293.7], [174.6, 220, 261.6], [196, 261.6, 392]];
    let step = 0;
    const play = () => {
      if (!this.ctx) return;
      const t = this.ctx.currentTime;
      for (const freq of chords[step % chords.length]) {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sine'; osc.frequency.value = freq;
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(0.022, t + 1.6);
        g.gain.linearRampToValueAtTime(0, t + 4.4);
        osc.connect(g).connect(this.master);
        osc.start(t); osc.stop(t + 4.6);
      }
      step++;
      this.padTimer = setTimeout(play, 4200);
    };
    play();
  }

  setSlide(speed, sweeping) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    this.slideGain.gain.setTargetAtTime(Math.min(0.16, speed * 0.02), t, 0.08);
    this.sweepGain.gain.setTargetAtTime(sweeping ? 0.11 : 0, t, 0.05);
  }

  clack(power) {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(1900 + Math.min(900, power * 260), t);
    osc.frequency.exponentialRampToValueAtTime(720, t + 0.07);
    g.gain.setValueAtTime(Math.min(0.5, 0.12 + power * 0.16), t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
    osc.connect(g).connect(this.master);
    osc.start(t); osc.stop(t + 0.18);
  }

  release() { this.blip(520, 0.09, 0.08); }
  score(points) {
    for (let i = 0; i < Math.min(4, points + 1); i++) {
      setTimeout(() => this.blip(523 * Math.pow(1.335, i), 0.22, 0.11), i * 130);
    }
  }
  blank() { this.blip(330, 0.25, 0.08); }

  blip(freq, dur, vol) {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine'; osc.frequency.value = freq;
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(g).connect(this.master);
    osc.start(t); osc.stop(t + dur + 0.02);
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }
}
