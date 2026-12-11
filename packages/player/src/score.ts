/**
 * The score: indie electro pop at 120 BPM, synthesised live with WebAudio (no audio files).
 * Each page has an intro that plays once and a loop that holds the page until the viewer taps.
 * Rhythm and chords follow one global beat grid, so moving between pages never breaks the groove.
 * The AudioContext clock is the master clock for the visuals too.
 */

export const BPM = 120;
/** One sixteenth note, in seconds. */
export const STEP = 60 / BPM / 4;
const mtof = (n: number) => 440 * Math.pow(2, (n - 69) / 12);

interface Chord { root: number; pad: number[]; arp: number[] }
const CHORDS: Chord[] = [
  { root: 45, pad: [57, 60, 64, 71], arp: [69, 72, 76, 79] }, // Am9
  { root: 41, pad: [53, 57, 60, 64], arp: [65, 69, 72, 76] }, // Fmaj7
  { root: 48, pad: [55, 60, 62, 67], arp: [67, 72, 74, 76] }, // Cadd9
  { root: 43, pad: [55, 59, 62, 64], arp: [67, 71, 74, 79] }, // G6
];
/** The hook: step -> [note, length in steps]. Each montage card owns one bar of it. */
const HOOK: Record<number, [number, number]> = {
  0: [76, 3], 3: [81, 2], 5: [79, 2], 7: [76, 3], 10: [74, 2], 12: [76, 4], 16: [72, 3], 19: [69, 2], 21: [72, 2], 23: [74, 3], 26: [76, 6],
  32: [76, 3], 35: [79, 2], 37: [76, 2], 39: [74, 3], 42: [72, 2], 44: [74, 4], 48: [71, 3], 51: [74, 3], 54: [67, 2], 56: [69, 8],
};

export type SectionKey = 'cold' | 'year' | 'conv' | 'words' | 'hour' | 'lens' | 'card' | 'shatter' | 'persona' | 'final';
export interface Section {
  key: SectionKey;
  /** Montage card index, picks its bar of the hook. */
  k: number;
  /** Steps played once. */
  intro: number;
  /** [first step, length] repeated until the viewer taps. */
  loop: [number, number];
}

export const SHAPES: Record<SectionKey, Pick<Section, 'intro' | 'loop'>> = {
  cold: { intro: 32, loop: [32, 32] }, year: { intro: 16, loop: [16, 32] }, conv: { intro: 0, loop: [0, 32] },
  words: { intro: 16, loop: [16, 32] }, hour: { intro: 0, loop: [0, 32] }, lens: { intro: 64, loop: [32, 32] },
  card: { intro: 0, loop: [0, 32] }, shatter: { intro: 16, loop: [16, 16] }, persona: { intro: 0, loop: [0, 64] },
  final: { intro: 64, loop: [64, 64] },
};

export const localStep = (s: Section, step: number) => (step < s.intro ? step : s.loop[0] + ((step - s.intro) % s.loop[1]));

/** How much each page pushes. Transitions build up into higher pages and breathe down into lower ones. */
export const ENERGY: Record<SectionKey, number> = { cold: 0, year: 1, conv: 3, words: 2.5, hour: 1, lens: 2, card: 3, shatter: 2, persona: 4, final: 2 };
/** Pad brightness per page, also used for the pad that fills a page's first partial bar. */
const PAD_CUT: Record<SectionKey, number> = { cold: 900, year: 1700, conv: 4200, words: 3600, hour: 1200, lens: 3000, card: 4600, shatter: 2400, persona: 4600, final: 3400 };

export class Music {
  readonly ctx: BaseAudioContext;
  readonly out: GainNode;
  readonly lp: BiquadFilterNode;
  private readonly drums: GainNode;
  private readonly music: GainNode;
  private readonly fx: GainNode;
  /** Bypasses the breakdown filter, for the radar ping. */
  readonly dry: GainNode;
  private readonly verbIn: GainNode;
  private readonly dlyIn: GainNode;
  private readonly noise: AudioBuffer;
  private ch: Chord = CHORDS[0];

  constructor(ctx: BaseAudioContext) {
    const c = (this.ctx = ctx);
    this.out = c.createGain();
    this.out.gain.value = 0.9;
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -14; comp.knee.value = 8; comp.ratio.value = 3.5; comp.attack.value = 0.004; comp.release.value = 0.18;
    const clip = c.createWaveShaper();
    const curve = new Float32Array(1024);
    for (let i = 0; i < 1024; i++) { const x = i / 511.5 - 1; curve[i] = Math.tanh(1.4 * x) / Math.tanh(1.4); }
    clip.curve = curve;
    this.lp = c.createBiquadFilter(); this.lp.type = 'lowpass'; this.lp.frequency.value = 20000; this.lp.Q.value = 0.9;
    this.drums = c.createGain(); this.music = c.createGain(); this.fx = c.createGain();
    for (const b of [this.drums, this.music, this.fx]) b.connect(this.lp);
    this.lp.connect(clip); clip.connect(comp);
    comp.connect(this.out); this.out.connect(c.destination);
    this.dry = c.createGain(); this.dry.connect(clip);
    // Reverb from a generated impulse.
    this.verbIn = c.createGain();
    const verb = c.createConvolver(); verb.buffer = this.impulse(2.6, 3.2);
    this.verbIn.connect(verb); verb.connect(this.fx);
    // Dotted-eighth delay with a darkening feedback loop.
    this.dlyIn = c.createGain();
    const dly = c.createDelay(1); dly.delayTime.value = STEP * 3;
    const fb = c.createGain(); fb.gain.value = 0.36;
    const dlp = c.createBiquadFilter(); dlp.type = 'lowpass'; dlp.frequency.value = 2400;
    this.dlyIn.connect(dly); dly.connect(dlp); dlp.connect(fb); fb.connect(dly); dlp.connect(this.fx);
    const dv = c.createGain(); dv.gain.value = 0.25; dlp.connect(dv); dv.connect(this.verbIn);
    this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
    const nd = this.noise.getChannelData(0);
    for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
  }

  private impulse(sec: number, decay: number): AudioBuffer {
    const c = this.ctx, len = Math.floor(c.sampleRate * sec), b = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay); }
    return b;
  }
  private send(node: AudioNode, verb = 0, dly = 0) {
    if (verb) { const g = this.ctx.createGain(); g.gain.value = verb; node.connect(g); g.connect(this.verbIn); }
    if (dly) { const g = this.ctx.createGain(); g.gain.value = dly; node.connect(g); g.connect(this.dlyIn); }
  }
  private noiseSrc(t: number, dur: number) { const s = this.ctx.createBufferSource(); s.buffer = this.noise; s.start(t, Math.random() * 1.5, dur + 0.05); return s; }
  private duck(t: number, depth = 0.5) { const g = this.music.gain; g.cancelScheduledValues(t); g.setValueAtTime(depth, t); g.linearRampToValueAtTime(1, t + 0.24); }

  /* ---- drums ---- */
  kick(t: number, v = 1) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain();
    o.frequency.setValueAtTime(155, t); o.frequency.exponentialRampToValueAtTime(46, t + 0.12);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.95 * v, t + 0.004); g.gain.exponentialRampToValueAtTime(0.001, t + 0.42);
    o.connect(g); g.connect(this.drums); o.start(t); o.stop(t + 0.45);
    const n = this.noiseSrc(t, 0.01), hp = c.createBiquadFilter(), ng = c.createGain();
    hp.type = 'highpass'; hp.frequency.value = 2500; ng.gain.setValueAtTime(0.18 * v, t); ng.gain.exponentialRampToValueAtTime(0.001, t + 0.012);
    n.connect(hp); hp.connect(ng); ng.connect(this.drums);
    this.duck(t, 1 - 0.55 * v);
  }
  clap(t: number, v = 1) {
    const c = this.ctx, bp = c.createBiquadFilter(), g = c.createGain();
    bp.type = 'bandpass'; bp.frequency.value = 1500; bp.Q.value = 0.9;
    for (const o of [0, 0.011, 0.023]) { g.gain.setValueAtTime(0.48 * v, t + o); g.gain.exponentialRampToValueAtTime(0.05, t + o + 0.009); }
    g.gain.setValueAtTime(0.3 * v, t + 0.034); g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
    const n = this.noiseSrc(t, 0.25); n.connect(bp); bp.connect(g); g.connect(this.drums); this.send(g, 0.35);
  }
  snare(t: number, v = 1) {
    const c = this.ctx, bp = c.createBiquadFilter(), g = c.createGain(), o = c.createOscillator(), og = c.createGain();
    bp.type = 'bandpass'; bp.frequency.value = 1900; bp.Q.value = 0.7;
    g.gain.setValueAtTime(0.3 * v, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.13);
    const n = this.noiseSrc(t, 0.15); n.connect(bp); bp.connect(g); g.connect(this.drums);
    o.type = 'triangle'; o.frequency.setValueAtTime(200, t); o.frequency.exponentialRampToValueAtTime(140, t + 0.08);
    og.gain.setValueAtTime(0.25 * v, t); og.gain.exponentialRampToValueAtTime(0.001, t + 0.1); o.connect(og); og.connect(this.drums); o.start(t); o.stop(t + 0.12);
    this.send(g, 0.2);
  }
  hat(t: number, v = 1, open = false) {
    const c = this.ctx, hp = c.createBiquadFilter(), g = c.createGain(), d = open ? 0.28 : 0.045;
    hp.type = 'highpass'; hp.frequency.value = 7800;
    g.gain.setValueAtTime(0.16 * v, t); g.gain.exponentialRampToValueAtTime(0.001, t + d);
    const n = this.noiseSrc(t, d); n.connect(hp); hp.connect(g); g.connect(this.drums);
  }
  rim(t: number, v = 1) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain();
    o.type = 'square'; o.frequency.value = 1750; g.gain.setValueAtTime(0.05 * v, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.03);
    o.connect(g); g.connect(this.drums); o.start(t); o.stop(t + 0.04); this.send(g, 0.5);
  }

  /* ---- tonal ---- */
  bass(note: number, t: number, dur: number, v = 1) {
    const c = this.ctx, a = c.createOscillator(), b = c.createOscillator(), lp = c.createBiquadFilter(), g = c.createGain(), bg = c.createGain();
    a.type = 'sawtooth'; b.type = 'square'; a.frequency.value = mtof(note); b.frequency.value = mtof(note - 12); bg.gain.value = 0.55;
    lp.type = 'lowpass'; lp.Q.value = 5; lp.frequency.setValueAtTime(1500, t); lp.frequency.exponentialRampToValueAtTime(240, t + 0.2);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.14 * v, t + 0.006); g.gain.setTargetAtTime(0.09 * v, t + 0.05, 0.08);
    g.gain.setTargetAtTime(0.0001, t + dur, 0.03);
    a.connect(lp); b.connect(bg); bg.connect(lp); lp.connect(g); g.connect(this.music);
    a.start(t); b.start(t); a.stop(t + dur + 0.2); b.stop(t + dur + 0.2);
  }
  sub(note: number, t: number, dur: number, v = 1) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain();
    o.type = 'sine'; o.frequency.value = mtof(note);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.055 * v, t + 0.3); g.gain.setTargetAtTime(0.0001, t + dur - 0.2, 0.2);
    o.connect(g); g.connect(this.music); o.start(t); o.stop(t + dur + 1);
  }
  pad(notes: number[], t: number, dur: number, cut: number, v = 1) {
    const c = this.ctx, lp = c.createBiquadFilter(), g = c.createGain();
    lp.type = 'lowpass'; lp.frequency.value = cut; lp.Q.value = 0.6;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.034 * v, t + 0.35); g.gain.setTargetAtTime(0.0001, t + dur, 0.35);
    for (const n of notes) for (const det of [-7, 7]) {
      const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = mtof(n); o.detune.value = det;
      o.connect(lp); o.start(t); o.stop(t + dur + 1.6);
    }
    lp.connect(g); g.connect(this.music); this.send(g, 0.4);
  }
  lead(note: number, t: number, dur: number, v = 1) {
    const c = this.ctx, a = c.createOscillator(), b = c.createOscillator(), lp = c.createBiquadFilter(), g = c.createGain();
    const lfo = c.createOscillator(), lg = c.createGain();
    a.type = 'square'; b.type = 'sawtooth'; a.frequency.value = mtof(note); b.frequency.value = mtof(note); b.detune.value = 6;
    lfo.frequency.value = 5.4; lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(14, t + 0.25);
    lfo.connect(lg); lg.connect(a.detune); lg.connect(b.detune);
    lp.type = 'lowpass'; lp.Q.value = 2; lp.frequency.setValueAtTime(5600, t); lp.frequency.exponentialRampToValueAtTime(2600, t + 0.25);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.075 * v, t + 0.012); g.gain.setTargetAtTime(0.05 * v, t + 0.04, 0.1);
    g.gain.setTargetAtTime(0.0001, t + dur, 0.05);
    a.connect(lp); b.connect(lp); lp.connect(g); g.connect(this.music); this.send(g, 0.22, 0.34);
    for (const o of [a, b, lfo]) { o.start(t); o.stop(t + dur + 0.4); }
  }
  pluck(note: number, t: number, v = 1, decay = 0.55, verb = 0.32, dest: AudioNode | null = null) {
    const c = this.ctx, car = c.createOscillator(), mod = c.createOscillator(), mg = c.createGain(), g = c.createGain(), f = mtof(note);
    car.frequency.value = f; mod.frequency.value = f * 2; mg.gain.setValueAtTime(f * 2.4, t); mg.gain.exponentialRampToValueAtTime(1, t + decay);
    mod.connect(mg); mg.connect(car.frequency);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.13 * v, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + decay * 1.6);
    car.connect(g); g.connect(dest ?? this.music); this.send(g, verb, 0.38);
    car.start(t); mod.start(t); car.stop(t + decay * 1.7); mod.stop(t + decay * 1.7);
  }
  tick(t: number, v = 1) {
    const c = this.ctx, bp = c.createBiquadFilter(), g = c.createGain();
    bp.type = 'bandpass'; bp.frequency.value = 2600 + Math.random() * 2200; bp.Q.value = 3;
    g.gain.setValueAtTime(0.22 * v, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.018);
    const n = this.noiseSrc(t, 0.02); n.connect(bp); bp.connect(g); g.connect(this.drums); this.send(g, 0.15);
  }
  riser(t: number, dur: number, v = 1) {
    const c = this.ctx, bp = c.createBiquadFilter(), g = c.createGain();
    bp.type = 'bandpass'; bp.Q.value = 3; bp.frequency.setValueAtTime(350, t); bp.frequency.exponentialRampToValueAtTime(7500, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.2 * v, t + dur * 0.95); g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.02);
    const n = this.noiseSrc(t, dur); n.connect(bp); bp.connect(g); g.connect(this.fx); this.send(g, 0.3);
  }
  impact(t: number, v = 1) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain();
    o.frequency.setValueAtTime(72, t); o.frequency.exponentialRampToValueAtTime(30, t + 1.3);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.75 * v, t + 0.01); g.gain.exponentialRampToValueAtTime(0.001, t + 1.8);
    o.connect(g); g.connect(this.fx); o.start(t); o.stop(t + 1.9);
    const n = this.noiseSrc(t, 0.6), lp = c.createBiquadFilter(), ng = c.createGain();
    lp.type = 'lowpass'; lp.frequency.value = 900; ng.gain.setValueAtTime(0.4 * v, t); ng.gain.exponentialRampToValueAtTime(0.001, t + 0.6);
    n.connect(lp); lp.connect(ng); ng.connect(this.fx); this.send(ng, 0.7);
  }
  crash(t: number, v = 1) {
    const c = this.ctx, hp = c.createBiquadFilter(), g = c.createGain();
    hp.type = 'highpass'; hp.frequency.value = 5000; g.gain.setValueAtTime(0.14 * v, t); g.gain.exponentialRampToValueAtTime(0.001, t + 1.6);
    const n = this.noiseSrc(t, 1.6); n.connect(hp); hp.connect(g); g.connect(this.drums); this.send(g, 0.4);
  }
  /** A line being drawn: sine glide plus delay. */
  sweep(t: number, dur: number) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(220, t); o.frequency.exponentialRampToValueAtTime(880, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.08, t + 0.1); g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.1);
    o.connect(g); g.connect(this.fx); this.send(g, 0.5, 0.3); o.start(t); o.stop(t + dur + 0.2);
  }
  filterTo(t: number, f: number, tc = 0.08) { const p = this.lp.frequency; p.cancelScheduledValues(t); p.setTargetAtTime(f, t, tc); }

  /* ---- arrangement ---- */

  /** Kicks are dropped between these times: the breath before a quiet page. */
  private kickMute: [number, number] = [0, 0];

  private groove(q: number, t: number, { kick = true, clap = true, hats = 1, bass = true } = {}) {
    const ch = this.ch;
    if (kick && q % 4 === 0 && !(t >= this.kickMute[0] && t < this.kickMute[1])) this.kick(t);
    if (clap && (q === 4 || q === 12)) this.clap(t);
    if (hats) { if (q % 4 === 2) this.hat(t, hats, q === 14); else if (q % 2 === 1) this.hat(t, 0.35 * hats); }
    if (bass && q % 2 === 0) this.bass(q % 4 === 2 ? ch.root + 12 : q === 14 ? ch.root + 7 : ch.root, t, STEP * (q % 4 === 2 ? 0.9 : 1.6));
  }

  /**
   * One sixteenth of music.
   * @param e  steps since this page started (drives the page's own choreography)
   * @param g  global step since playback started (drives rhythm and harmony, so the beat never jumps)
   * @param q0 where in the bar this page started
   */
  schedule(S: Section, e: number, g: number, q0: number, t: number) {
    const s = localStep(S, e), q = g % 16, bar = Math.floor(s / 16), first = e === 0;
    const ci = Math.floor(g / 16) % 4;
    this.ch = CHORDS[ci];
    const ch = this.ch;
    // Harmony never stops: a page that starts mid-bar fills the rest of that bar with its pad.
    if (first && q !== 0 && S.key !== 'cold') this.pad(ch.pad, t, (16 - q) * STEP + 0.3, PAD_CUT[S.key], 0.8);
    if (first && S.key !== 'hour' && S.key !== 'lens') this.filterTo(t, 20000, 0.05);
    switch (S.key) {
      case 'cold': // one line draws, the field multiplies, then it breathes while you read
        if (first) { this.pad(ch.pad, t, 4, 800, 0.7); this.sweep(t, 1.0); }
        if (s === 8) { this.tick(t, 1); this.pluck(88, t, 0.6, 0.8, 0.6); }
        if (s >= 12 && s <= 28 && s % 2 === 0) { const k = (s - 12) / 2; this.pluck(CHORDS[0].arp[k % 4] + 12 * Math.floor(k / 4), t, 0.75, 0.4); }
        if (s >= 32) {
          if (q === 0) { this.pad(ch.pad, t, 2, 900, 0.75); this.sub(ch.root - 12, t, 2, 0.4); }
          if (q % 4 === 0) this.pluck(ch.arp[(q / 4) % 4] + 12, t, 0.28, 0.7, 0.6);
        }
        break;
      case 'year': // the pulse arrives
        if (q === 0) { this.pad(ch.pad, t, 2, 1700, 0.9); this.sub(ch.root - 12, t, 2, 0.6); }
        if (q % 4 === 0) this.kick(t, 0.55);
        if (q % 4 === 2) this.hat(t, 0.5);
        if (s >= 16 && q % 2 === 0) this.bass(ch.root, t, STEP * 1.4, 0.7);
        if (first) ch.arp.forEach((n, i) => this.pluck(n, t + i * STEP * 0.5, 0.4, 0.5));
        if (bar === 2 && q === 12) this.rim(t, 0.6);
        break;
      case 'conv': // first colour, first drop
        if (first) { this.impact(t, 0.75); this.crash(t); }
        if (q === 0) this.pad(ch.pad, t, 2, 4200);
        this.groove(q, t);
        break;
      case 'words': // typing over the groove, then the number freezes
        if (q === 0) this.pad(ch.pad, t, 2, 3600);
        this.groove(q, t, { clap: s >= 16 });
        if (s < 16) this.tick(t, 0.6 + Math.random() * 0.3);
        else if (q % 8 === 5) this.tick(t, 0.35);
        if (e === 16) { this.crash(t, 0.7); this.pluck(88, t, 0.5, 0.6); }
        break;
      case 'hour': // breakdown: filter closed, heartbeat, radar ping each bar
        if (first) this.filterTo(t, 650, 0.1);
        if (q === 0) { this.pad(ch.pad, t, 2, 1200, 0.85); this.sub(ch.root - 12, t, 2, 0.9); this.pluck(93, t, 0.9, 1.4, 0.8, this.dry); this.kick(t, 0.75); }
        if (q === 3) this.kick(t, 0.4);
        if (q === 8) this.rim(t, 0.7);
        break;
      case 'lens': // filter opens, glass shimmer, half-time, the fly-through, then it grooves
        if (first) { const p = this.lp.frequency; p.cancelScheduledValues(t); p.setValueAtTime(Math.min(p.value, 650), t); p.exponentialRampToValueAtTime(18000, t + 1.9); this.riser(t, 1.9, 0.7); }
        if (q === 0) this.pad(ch.pad, t, 2, 3000);
        if (s < 32 && Math.random() < 0.55) this.pluck(ch.arp[(s * 5) % 4] + 24, t, 0.28, 0.3, 0.6);
        if (s >= 32 && q % 4 === 2 && Math.random() < 0.5) this.pluck(ch.arp[q % 4] + 24, t, 0.2, 0.3, 0.6);
        if (s >= 16 && s < 32) { if (q === 0) { this.kick(t, 0.9); this.bass(ch.root, t, 1.6, 0.8); } if (q === 8) this.clap(t); if (q % 2 === 0) this.hat(t, 0.5); }
        if (e === 32) { this.impact(t, 0.9); this.crash(t); ch.arp.forEach((n, i) => this.pluck(n + 12, t + i * STEP, 0.6, 0.6)); }
        if (s >= 32) this.groove(q, t, { hats: 0.8 });
        break;
      case 'card': { // montage: every card is a hit, and its first full bar plays the hook over the current chord
        if (first) { this.impact(t, 0.65); this.crash(t); }
        if (q === 0) this.pad(ch.pad, t, 2, 4600, 1.1);
        this.groove(q, t);
        const b = Math.floor((e + q0) / 16);
        if (b === (q0 === 0 ? 0 : 1)) { const h = HOOK[ci * 16 + q]; if (h) this.lead(h[0], t, h[1] * STEP); }
        else if (q % 2 === 1) this.pluck(ch.arp[(q >> 1) % 4] + 12, t, 0.2, 0.25);
        break;
      }
      case 'shatter': // words speed up, the kick drops out, and it holds: your tap is the drop
        if (q === 0) this.pad(ch.pad, t, 2, 2400);
        if (s < 16) { this.groove(q, t, { kick: false, clap: q === 12 }); this.tick(t, 0.8); if (q % 2) this.tick(t + STEP / 2, 0.6); }
        else {
          this.hat(t, 0.3 + q / 28);
          if (q % 2 === 0) this.tick(t, 0.7);
          if (q === 0) this.sub(ch.root - 12, t, 2, 0.6);
          if (q >= 12) this.snare(t, 0.2 + (q - 12) * 0.12);
        }
        break;
      case 'persona': { // the drop: everything, plus the hook in step with the chords
        if (first) { this.impact(t, 1); this.crash(t); }
        if (q === 0) this.pad(ch.pad, t, 2, 4600, 1.15);
        this.groove(q, t);
        const h = HOOK[g % 64];
        if (h) this.lead(h[0], t, h[1] * STEP);
        if (q % 2 === 1) this.pluck(ch.arp[(q >> 1) % 4] + 12, t, 0.22, 0.2);
        break;
      }
      case 'final': // groove without lead, then an endless ambient tail
        if (s < 64) { if (q === 0) this.pad(ch.pad, t, 2, 3400); this.groove(q, t, { hats: 0.6 }); if (first) this.crash(t, 0.6); }
        else {
          if (q === 0) { this.pad(ch.pad, t, 2, 1300, 0.8); this.sub(ch.root - 12, t, 2, 0.5); }
          if (q % 4 === 0) this.pluck(ch.arp[(q / 4) % 4] + 12, t, 0.3, 0.6, 0.6);
        }
        break;
    }
  }

  /**
   * The bridge between two pages, played over the old page's last beat.
   * Going up in energy: a snare roll and a riser into the downbeat. Going down: the kick drops out,
   * a reversed cymbal swells and the filter closes, so the quiet page lands softly, with no hard cut.
   */
  fill(from: Section, to: Section, t0: number, steps: number) {
    const dur = steps * STEP, end = t0 + dur;
    const up = ENERGY[to.key] >= ENERGY[from.key];
    const p = this.lp.frequency;
    if (to.key === 'hour') { p.cancelScheduledValues(t0); p.setValueAtTime(Math.max(700, p.value), t0); p.exponentialRampToValueAtTime(650, end); }
    else if (from.key === 'hour') { p.cancelScheduledValues(t0); p.setValueAtTime(650, t0); p.exponentialRampToValueAtTime(14000, end); }
    if (up) {
      for (let i = 0; i < steps; i++) this.snare(t0 + i * STEP, 0.16 + (0.55 * (i + 1)) / steps);
      this.riser(t0, dur, 0.55 + 0.1 * steps);
      if (ENERGY[to.key] >= 3) this.hat(end - STEP / 2, 0.6, true);
    } else {
      this.kickMute = [t0, end];
      this.reverseCymbal(t0, dur);
      if (to.key !== 'hour') { p.cancelScheduledValues(t0); p.setValueAtTime(p.value > 0 ? Math.min(p.value, 20000) : 20000, t0); p.exponentialRampToValueAtTime(1400, end); }
    }
  }

  /** A cymbal played backwards: swells into the downbeat. */
  reverseCymbal(t: number, dur: number, v = 0.7) {
    const c = this.ctx, hp = c.createBiquadFilter(), g = c.createGain();
    hp.type = 'highpass'; hp.frequency.value = 4200;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.13 * v, t + dur * 0.97); g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.03);
    const n = this.noiseSrc(t, dur + 0.05); n.connect(hp); hp.connect(g); g.connect(this.drums); this.send(g, 0.5);
  }
}
