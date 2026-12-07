// Harbor Derby: all sound is synthesized with WebAudio. No audio files, no network.
// One job: kick thumps, whistle blasts, crowd cheers and the goal jingle.

export class SoundFX {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.master = null;
  }

  // Must be called from a user gesture at least once; safe to call any time.
  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.5;
      this.master.connect(this.ctx.destination);
    } catch (e) {
      this.ctx = null;
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }

  _noiseBuffer(seconds) {
    const len = Math.floor(this.ctx.sampleRate * seconds);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    return buf;
  }

  _tone(freq, dur, type, gain, when = 0, slideTo = null) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + when;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo !== null) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(gain, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  _noise(dur, gain, filterFreq, when = 0, type = 'bandpass') {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + when;
    const src = this.ctx.createBufferSource();
    src.buffer = this._noiseBuffer(dur + 0.1);
    const filter = this.ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = filterFreq;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(gain, t0 + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.master);
    src.start(t0);
    src.stop(t0 + dur + 0.1);
  }

  // Ball kicked: low thump plus a short swish.
  kick(power = 0.5) {
    this.ensure();
    this._tone(140 + power * 60, 0.09, 'sine', 0.5 + power * 0.4, 0, 55);
    this._noise(0.08, 0.12 + power * 0.15, 900);
  }

  // Pass: softer, shorter thump.
  pass() {
    this.ensure();
    this._tone(170, 0.06, 'sine', 0.3, 0, 70);
  }

  // Bounce off the ground.
  bounce(strength = 0.3) {
    this.ensure();
    this._tone(110, 0.05, 'sine', 0.12 * strength, 0, 60);
  }

  // Referee whistle: one blast, or two for full time.
  whistle(blasts = 1) {
    this.ensure();
    for (let i = 0; i < blasts; i++) {
      const w = i * 0.45;
      this._tone(2350, 0.38, 'square', 0.12, w);
      this._tone(2480, 0.38, 'square', 0.08, w);
    }
  }

  // Crowd cheer: filtered noise swell, louder on goals.
  cheer(big = false) {
    this.ensure();
    const dur = big ? 2.6 : 1.1;
    const gain = big ? 0.5 : 0.22;
    this._noise(dur, gain, 1100, 0, 'bandpass');
    this._noise(dur * 0.8, gain * 0.6, 2600, 0.05, 'highpass');
    if (big) {
      // Goal jingle: rising notes over the cheer.
      const notes = [523, 659, 784, 1047];
      notes.forEach((f, i) => this._tone(f, 0.22, 'triangle', 0.22, 0.15 + i * 0.13));
    }
  }

  // Short disappointed groan for a big save or a miss.
  groan() {
    this.ensure();
    this._noise(0.7, 0.14, 500, 0, 'lowpass');
    this._tone(220, 0.5, 'sawtooth', 0.05, 0, 160);
  }

  // Menu click blip.
  click() {
    this.ensure();
    this._tone(660, 0.07, 'triangle', 0.2);
  }
}
