// Sundae Sprint GP — fully synthesised WebAudio: engine hum, wind,
// countdown beeps, item jingles, spins and the finish fanfare.
export class SoundBank {
  constructor() {
    this.ctx = null; this.muted = false;
    this.engineOsc = null; this.engineGain = null; this.windGain = null;
  }
  ensure() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.5;
    this.master.connect(this.ctx.destination);
    // Engine: two detuned saws through a lowpass, pitch follows speed.
    this.engineOsc = this.ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineOsc2 = this.ctx.createOscillator();
    this.engineOsc2.type = 'square';
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass'; filter.frequency.value = 900;
    this.engineGain = this.ctx.createGain(); this.engineGain.gain.value = 0;
    this.engineOsc.connect(filter); this.engineOsc2.connect(filter);
    filter.connect(this.engineGain); this.engineGain.connect(this.master);
    this.engineOsc.start(); this.engineOsc2.start();
    // Wind: filtered noise, gain follows speed.
    const len = this.ctx.sampleRate * 2;
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer; noise.loop = true;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass'; bp.frequency.value = 600; bp.Q.value = 0.6;
    this.windGain = this.ctx.createGain(); this.windGain.gain.value = 0;
    noise.connect(bp); bp.connect(this.windGain); this.windGain.connect(this.master);
    noise.start();
  }
  setMuted(m) {
    this.muted = m;
    if (this.master) this.master.gain.value = m ? 0 : 0.5;
  }
  updateEngine(speedPct, racing, boosting) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const base = 55 + speedPct * 165 + (boosting ? 35 : 0);
    this.engineOsc.frequency.setTargetAtTime(base, t, 0.06);
    this.engineOsc2.frequency.setTargetAtTime(base * 1.5 + 3, t, 0.06);
    this.engineGain.gain.setTargetAtTime(racing ? 0.05 + speedPct * 0.05 : 0, t, 0.1);
    this.windGain.gain.setTargetAtTime(racing ? speedPct * speedPct * 0.11 : 0, t, 0.15);
  }
  tone(freq, dur, type = 'sine', vol = 0.22, delay = 0, slideTo = null) {
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type; osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(gain); gain.connect(this.master);
    osc.start(t0); osc.stop(t0 + dur + 0.02);
  }
  count(final) { this.tone(final ? 880 : 440, final ? 0.5 : 0.22, 'square', 0.18); }
  pickup() { this.tone(660, 0.12, 'triangle', 0.2); this.tone(990, 0.16, 'triangle', 0.2, 0.09); }
  boost() { this.tone(300, 0.45, 'sawtooth', 0.16, 0, 1200); }
  shell() { this.tone(900, 0.35, 'sine', 0.18, 0, 300); }
  banana() { this.tone(500, 0.18, 'triangle', 0.18, 0, 700); }
  star() { [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.22, 'triangle', 0.2, i * 0.09)); }
  spin() { this.tone(700, 0.6, 'square', 0.14, 0, 140); }
  pad() { this.tone(440, 0.3, 'sawtooth', 0.12, 0, 990); }
  lap() { this.tone(784, 0.16, 'triangle', 0.2); this.tone(1046, 0.24, 'triangle', 0.2, 0.13); }
  fanfare(win) {
    const notes = win ? [523, 659, 784, 1046, 784, 1046] : [392, 370, 349, 330];
    notes.forEach((f, i) => this.tone(f, 0.34, 'triangle', 0.22, i * 0.17));
  }
}
