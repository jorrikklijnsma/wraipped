/**
 * "Read between the lines": the picture. One field of 52 lines (one per week) that every page
 * uses differently, a glass lens, a cloud of particles, and the words, all drawn on canvases.
 * The stage has no clock of its own: whoever owns it says what time it is, so live playback,
 * screenshots and video export all draw exactly the same frames.
 */
import * as THREE from 'three';
import type { Page, Wrapped } from '@wraipped/core';
import { C, looksFor, type Look } from './looks';
import { MONO, SANS, balance, setStyle, wrap, type TextStyle } from './text';

export interface StageOptions {
  data: Wrapped;
  /** live: shows TAP when a page waits. export: shows the brand line and fills the bars over each page's duration. */
  mode: 'live' | 'export';
  /** Export only: seconds each page lasts. */
  durations?: number[];
  /** A single shareable card: no progress bars, no page number. */
  card?: boolean;
}

/* ---------- height maps: text drawn on a canvas, blurred into a relief ---------- */

const MW = 360, MH = 640;
const BAND: [number, number] = [0.23, 0.77];
const FINAL_BAND: [number, number] = [0.37, 0.67];

function boxBlur(src: Float32Array, w: number, h: number, r: number): Float32Array {
  const tmp = new Float32Array(w * h), out = new Float32Array(w * h), win = 2 * r + 1;
  for (let y = 0; y < h; y++) {
    let acc = 0; const row = y * w;
    for (let x = -r; x <= r; x++) acc += src[row + Math.min(w - 1, Math.max(0, x))];
    for (let x = 0; x < w; x++) { tmp[row + x] = acc / win; acc += src[row + Math.min(w - 1, x + r + 1)] - src[row + Math.max(0, x - r)]; }
  }
  for (let x = 0; x < w; x++) {
    let acc = 0;
    for (let y = -r; y <= r; y++) acc += tmp[Math.min(h - 1, Math.max(0, y)) * w + x];
    for (let y = 0; y < h; y++) { out[y * w + x] = acc / win; acc += tmp[Math.min(h - 1, y + r + 1) * w + x] - tmp[Math.max(0, y - r) * w + x]; }
  }
  return out;
}
const blur3 = (a: Float32Array, r: number) => boxBlur(boxBlur(boxBlur(a, MW, MH, r), MW, MH, r), MW, MH, r);

interface MaskOpts { size?: number; y?: number; maxW?: number }

function makeMasker() {
  const canvas = document.createElement('canvas');
  canvas.width = MW; canvas.height = MH;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })! as CanvasRenderingContext2D & { letterSpacing?: string };
  return (lines: string[], { size = 150, y = 0.5, maxW = 300 }: MaskOpts = {}): Float32Array => {
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, MW, MH);
    ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    let s = size;
    for (;;) {
      ctx.font = `800 ${s}px Unbounded, "Arial Black", sans-serif`;
      // A little tracking keeps commas and narrow digits from merging in the relief.
      if ('letterSpacing' in ctx) ctx.letterSpacing = `${Math.round(s * 0.045)}px`;
      if (Math.max(...lines.map(l => ctx.measureText(l).width)) <= maxW || s < 30) break;
      s -= 4;
    }
    lines.forEach((l, i) => ctx.fillText(l, MW / 2, MH * y + (i - (lines.length - 1) / 2) * s * 1.02));
    const d = ctx.getImageData(0, 0, MW, MH).data, a = new Float32Array(MW * MH);
    for (let i = 0; i < a.length; i++) a[i] = d[i * 4] / 255;
    return a;
  };
}

const easeIO = (k: number) => { k = Math.min(1, Math.max(0, k)); return k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2; };
const easeOut = (k: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, k)), 3);
const clamp01 = (k: number) => Math.max(0, Math.min(1, k));

const FIELD_FRAG = /* glsl */ `
  precision highp float;
  uniform sampler2D uA, uB, uW;
  uniform float uMix, uModeA, uModeB, uModeMix, uTime, uAmp, uCollapse, uN, uData, uDash, uScroll, uLines, uDrawX, uLensOnly, uSweepA, uSweepOn, uFieldA, uTint;
  uniform vec3 uBg, uFg, uLens, uRip; uniform vec2 uBand;
  varying vec2 vUv;
  const float ASPECT = 9.0 / 16.0;
  float hash(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 45758.5453); }
  // Line families, in band heights so every family has the same spacing.
  float family(float m, vec2 uv, float bh){
    vec2 p = (uv - vec2(0.5, (uBand.x + uBand.y) * 0.5)) * vec2(ASPECT, 1.0);
    if (m < 0.5) return (uv.y - uBand.x) / bh;
    if (m < 1.5) return dot(p, normalize(vec2(1.0, 1.6))) / bh + 0.5;
    if (m < 2.5) return p.x / bh + 0.5;
    return length(p) / bh * 1.15;
  }
  void main(){
    vec2 uv = vUv; float bh = uBand.y - uBand.x;
    float sweep = clamp(uMix * 1.5 - (1.0 - uv.y) * 0.5, 0.0, 1.0); sweep = sweep * sweep * (3.0 - 2.0 * sweep);
    float h = mix(texture2D(uA, uv).r, texture2D(uB, uv).r, sweep);
    // The lens: relief can live only under the glass.
    float ld = length((uv - uLens.xy) * vec2(ASPECT, 1.0));
    h *= mix(1.0, 1.0 - smoothstep(uLens.z * 0.8, uLens.z, ld), uLensOnly);
    float coord = mix(family(uModeA, uv, bh), family(uModeB, uv, bh), smoothstep(0.0, 1.0, uModeMix));
    coord = 0.5 + (coord - 0.5) * (1.0 - 0.92 * uCollapse);
    float wave = sin(uv.x * 7.0 + uTime * 1.3) * 0.16 + sin(uv.x * 2.3 - uTime * 0.7 + uv.y * 3.0) * 0.22;
    float rd = length((uv - uRip.xy) * vec2(ASPECT, 1.0)), age = uTime - uRip.z;
    float ripple = sin(rd * 70.0 - age * 9.0) * exp(-rd * 6.0) * exp(-age * 1.4) * step(0.0, age) * 1.5;
    float v = coord * uN + h * uAmp * (1.0 + 0.04 * sin(uTime * 1.7)) + wave * (1.0 - h * 0.8) + ripple;
    float idx = floor(v + 0.5);
    float wk = texture2D(uW, vec2((clamp(idx, 0.0, 51.0) + 0.5) / 52.0, 0.5)).r;
    float w = mix(0.11, mix(0.025, 0.42, pow(wk, 1.8)), uData);
    // Radar: lines glow behind the rotating beam.
    float ang = atan((uv.x - 0.5) * ASPECT, uv.y - (uBand.x + uBand.y) * 0.5);
    float glow = exp(-mod(uSweepA - ang, 6.2831853) * 1.6) * uSweepOn;
    // Inside a glyph the lines thicken until they almost touch, so the shape reads at a glance.
    float body = smoothstep(0.1, 0.75, h);
    w = mix(w, 0.45, body) + glow * 0.14;
    float d = abs(fract(v + 0.5) - 0.5), fw = fwidth(v) * 0.9;
    float band = smoothstep(uBand.x, uBand.x + 0.04, uv.y) * smoothstep(uBand.y, uBand.y - 0.04, uv.y);
    float line = (1.0 - smoothstep(w * band - fw, w * band + fw, d)) * step(0.001, band);
    // Lines become text: ragged right edge, word gaps, each line scrolling at its own pace.
    float t = uv.x * 24.0 + uScroll * (0.5 + 1.3 * hash(vec2(idx, 3.0)));
    float gap = step(fract(t), 0.14 + 0.2 * step(0.78, hash(vec2(idx, floor(t)))));
    float ragged = step(uv.x, 0.5 + 0.48 * hash(vec2(idx, 9.0)));
    line *= mix(1.0, (1.0 - gap) * ragged, uDash);
    // The opening: lines appear from the centre out, the first one is drawn.
    float off = abs(idx - 26.0);
    line *= step(off, uLines * 0.5) * (off < 0.5 ? step(uv.x, uDrawX) : 1.0);
    // A faint fill behind each glyph separates it from the field around it.
    vec3 bg = mix(uBg, uFg, 0.12 * uTint * body * band);
    vec3 fg = mix(uFg, vec3(1.0), glow * 0.35);
    gl_FragColor = vec4(mix(uBg, mix(bg, fg, line), uFieldA), 1.0);
  }`;

export class Stage {
  readonly gl: HTMLCanvasElement;
  readonly ov: HTMLCanvasElement;
  readonly pages: Page[];
  readonly looks: Look[];
  /** Index of the page on screen, -1 before the first. */
  cur = -1;
  pageStart = 0;

  private readonly data: Wrapped;
  private readonly mode: StageOptions['mode'];
  private readonly durations?: number[];
  private readonly card: boolean;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(30, 9 / 16, 0.1, 50);
  private readonly VW: number;
  private readonly VH: number;
  private readonly U: Record<string, { value: any }>;
  private readonly PU: Record<string, { value: any }>;
  private readonly lens: THREE.Mesh;
  private readonly dust: THREE.Points;
  private readonly maps = new Map<string, THREE.DataTexture>();
  private readonly mask = makeMasker();
  private readonly BLANK: THREE.DataTexture;
  private readonly octx: CanvasRenderingContext2D;
  private W = 1;
  private H = 1;
  private dpr = 1;
  private lastNow = 0;
  private leaveFrom = -1;
  private leaveUntil = -1;
  private collapseAt = -1;
  private collapseAmp = 0;
  private flags = { shown: false, flip: false };
  private lensUv: [number, number, number] = [-5, -5, 0.1];

  constructor(opts: StageOptions) {
    this.data = opts.data;
    this.mode = opts.mode;
    this.durations = opts.durations;
    this.card = opts.card ?? false;
    this.pages = opts.data.pages;
    this.looks = looksFor(this.pages);
    this.gl = document.createElement('canvas');
    this.ov = document.createElement('canvas');
    this.octx = this.ov.getContext('2d')!;
    // Throws if WebGL is unavailable: the caller shows a friendly message.
    this.renderer = new THREE.WebGLRenderer({ canvas: this.gl, antialias: true, preserveDrawingBuffer: opts.mode === 'export', powerPreference: 'high-performance' });
    this.camera.position.set(0, 0, 6);
    this.VH = 2 * 6 * Math.tan(THREE.MathUtils.degToRad(15));
    this.VW = (this.VH * 9) / 16;
    this.BLANK = this.getMap('');

    const weeks = this.pages.find(p => p.kind === 'year')?.weeks ?? this.data.metrics.weeks;
    const wData = new Uint8Array(52);
    weeks.slice(0, 52).forEach((v, i) => { wData[i] = Math.round(clamp01(v) * 255); });
    const wTex = new THREE.DataTexture(wData, 52, 1, THREE.RedFormat, THREE.UnsignedByteType);
    wTex.needsUpdate = true;

    this.U = {
      uA: { value: this.BLANK }, uB: { value: this.BLANK }, uW: { value: wTex }, uMix: { value: 1 },
      uModeA: { value: 0 }, uModeB: { value: 0 }, uModeMix: { value: 1 },
      uBg: { value: new THREE.Color(C.ink) }, uFg: { value: new THREE.Color(C.paper) },
      uTime: { value: 0 }, uAmp: { value: 2.0 }, uCollapse: { value: 0 }, uN: { value: 52 }, uData: { value: 0 }, uDash: { value: 0 }, uScroll: { value: 0 },
      uLines: { value: 999 }, uDrawX: { value: 2 }, uLens: { value: new THREE.Vector3(-5, -5, 0.1) }, uLensOnly: { value: 0 },
      uSweepA: { value: 0 }, uSweepOn: { value: 0 }, uFieldA: { value: 1 }, uTint: { value: 1 },
      uBand: { value: new THREE.Vector2(...BAND) }, uRip: { value: new THREE.Vector3(0.5, 0.5, -10) },
    };
    const field = new THREE.Mesh(new THREE.PlaneGeometry(this.VW, this.VH), new THREE.ShaderMaterial({
      uniforms: this.U, toneMapped: false,
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: FIELD_FRAG,
    }));
    this.scene.add(field);

    // The glass lens: real transmission with dispersion, refracting the field behind it.
    this.lens = new THREE.Mesh(new THREE.SphereGeometry(0.5, 128, 96), new THREE.MeshPhysicalMaterial({
      transmission: 1, thickness: 0.32, roughness: 0.02, ior: 1.5, dispersion: 2.5, metalness: 0, clearcoat: 0.5, envMapIntensity: 0.6,
    }));
    this.lens.visible = false;
    const key = new THREE.DirectionalLight(0xffffff, 2.4);
    key.position.set(-2, 3, 4);
    this.scene.add(this.lens, new THREE.AmbientLight(0xffffff, 0.6), key);

    // Dust: the lines shatter into particles that regroup as the persona.
    const PN = 22000;
    const geo = new THREE.BufferGeometry();
    const start = new Float32Array(PN * 3), end = new Float32Array(PN * 3), rand = new Float32Array(PN * 4);
    geo.setAttribute('position', new THREE.BufferAttribute(start, 3));
    geo.setAttribute('aEnd', new THREE.BufferAttribute(end, 3));
    geo.setAttribute('aRand', new THREE.BufferAttribute(rand, 4));
    this.PU = { uP: { value: 0 }, uA: { value: 0 }, uTime: { value: 0 }, uPx: { value: 1 }, uCol: { value: new THREE.Color(C.paper) } };
    this.dust = new THREE.Points(geo, new THREE.ShaderMaterial({
      uniforms: this.PU, transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
        uniform float uP, uTime, uPx; attribute vec3 aEnd; attribute vec4 aRand; varying float vA;
        void main(){
          float m = clamp((uP - aRand.x * 0.35) / 0.65, 0.0, 1.0);
          float e = m < 0.5 ? 4.0 * m * m * m : 1.0 - pow(-2.0 * m + 2.0, 3.0) / 2.0;
          vec3 p = mix(position, aEnd, e);
          float bump = sin(3.14159 * e);
          p.xy += normalize(position.xy + vec2(0.001, 0.0)) * bump * (0.5 + aRand.y * 1.4);
          p.xy += vec2(sin(uTime * 2.0 + aRand.z * 30.0), cos(uTime * 1.7 + aRand.w * 30.0)) * bump * 0.35;
          p.z += bump * (aRand.y - 0.5) * 2.0;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = (1.2 + aRand.w * 1.8) * uPx * (6.0 / -mv.z) * (1.0 + bump);
          vA = 0.55 + 0.45 * aRand.z;
        }`,
      fragmentShader: 'uniform float uA; uniform vec3 uCol; varying float vA; void main(){ float r = length(gl_PointCoord - 0.5); if (r > 0.5) discard; gl_FragColor = vec4(uCol * vA * uA * smoothstep(0.5, 0.1, r), 1.0); }',
    }));
    this.dust.frustumCulled = false;
    this.dust.visible = false;
    this.scene.add(this.dust);

    const persona = this.pages.find(p => p.kind === 'persona');
    if (persona?.value) {
      const a = this.mask(persona.value.split('|'), this.optsFor(persona.value)), pts: number[] = [];
      for (let y = 0; y < MH; y += 2) for (let x = 0; x < MW; x += 2) if (a[y * MW + x] > 0.5) pts.push(x / MW, 1 - y / MH);
      const toWorld = (u: number, v: number) => [(u - 0.5) * this.VW, (v - 0.5) * this.VH];
      const n = Math.max(1, pts.length / 2);
      for (let i = 0; i < PN; i++) {
        const v = BAND[0] + ((i % 52) / 52) * (BAND[1] - BAND[0]);
        const [sx, sy] = toWorld(Math.random(), v);
        start.set([sx, sy, 0], i * 3);
        const j = ((i * 7919) % n) * 2;
        const [ex, ey] = toWorld((pts[j] ?? 0.5) + (Math.random() - 0.5) * 0.004, (pts[j + 1] ?? 0.5) + (Math.random() - 0.5) * 0.003);
        end.set([ex, ey, 0], i * 3);
        rand.set([Math.random(), Math.random(), Math.random(), Math.random()], i * 4);
      }
    }
    // Draw every relief now, so no page stutters when it opens.
    for (const p of this.pages) if (p.value) this.getMap(p.value);
    this.getMap(String(this.data.year));
  }

  /* ---------- maps ---------- */

  private optsFor(key: string): MaskOpts | undefined {
    return key === String(this.data.year) ? { size: 120, y: 0.48, maxW: 250 } : key.includes('|') ? { size: 140, maxW: 290 } : undefined;
  }

  private getMap(key: string): THREE.DataTexture {
    let tex = this.maps.get(key);
    if (tex) return tex;
    const a = this.mask(key.split('|'), this.optsFor(key)), core = blur3(a, 1), soft = blur3(a, 7), out = new Uint8Array(MW * MH);
    for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) { const i = y * MW + x; out[(MH - 1 - y) * MW + x] = Math.min(255, (core[i] * 0.62 + soft[i] * 0.55) * 255); }
    tex = new THREE.DataTexture(out, MW, MH, THREE.RedFormat, THREE.UnsignedByteType);
    tex.minFilter = tex.magFilter = THREE.LinearFilter;
    tex.needsUpdate = true;
    this.maps.set(key, tex);
    return tex;
  }

  private pour(key: string) {
    this.U.uA.value = this.U.uMix.value > 0.5 ? this.U.uB.value : this.U.uA.value;
    this.U.uB.value = this.getMap(key);
    this.U.uMix.value = 0;
  }

  /* ---------- size and timeline ---------- */

  /** CSS size and pixel ratio. For export pass the video size and a ratio of 1. */
  setSize(w: number, h: number, dpr: number) {
    this.W = w; this.H = h; this.dpr = dpr;
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h, false);
    this.ov.width = Math.round(w * dpr);
    this.ov.height = Math.round(h * dpr);
    this.PU.uPx.value = (h * dpr) / 1280;
  }

  /** The colour the canvas really shows for a page colour (the field writes raw values: the bold Linefield look). */
  css(hex: number): string {
    return `#${new THREE.Color(hex).getHexString(THREE.LinearSRGBColorSpace)}`;
  }

  /** Page n starts at time `at`. */
  enter(n: number, at: number) {
    const P = this.pages[n], L = this.looks[n], U = this.U;
    const fromLeave = this.leaveUntil >= 0 && Math.abs(this.leaveUntil - at) < 0.05;
    this.cur = n; this.pageStart = at; this.flags = { shown: false, flip: false };
    this.leaveFrom = this.leaveUntil = -1;
    U.uBg.value.set(L.bg); U.uFg.value.set(L.fg); this.PU.uCol.value.set(L.fg);
    U.uModeA.value = U.uModeMix.value > 0.5 ? U.uModeB.value : U.uModeA.value;
    U.uModeB.value = L.mode;
    U.uModeMix.value = U.uModeA.value === L.mode ? 1 : 0;
    U.uDash.value = 0; U.uN.value = 52; U.uLines.value = 999; U.uDrawX.value = 2; U.uSweepOn.value = 0; U.uLensOnly.value = 0; U.uFieldA.value = 1;
    U.uData.value = P.kind === 'cold' ? 0 : P.kind === 'year' ? U.uData.value : 1;
    U.uTint.value = 1;
    U.uAmp.value = L.mode === 3 ? 1.35 : 2.0; // rings bend glyphs the most, so they get a gentler relief
    U.uBand.value.set(...(P.kind === 'final' ? FINAL_BAND : BAND));
    this.lens.visible = false;
    this.dust.visible = false;
    if (P.kind === 'final') this.pour(String(this.data.year));
    else if (P.kind === 'words') this.pour('');
    else if (P.kind === 'persona') { this.dust.visible = true; this.PU.uP.value = 0; this.PU.uA.value = 1; U.uFieldA.value = 0; U.uA.value = this.BLANK; U.uB.value = this.BLANK; }
    else this.pour(P.value ?? '');
    // Big numbers cut in with a squeeze; other pages release the squeeze the transition built up.
    this.collapseAt = at;
    this.collapseAmp = L.snap ? 1 : fromLeave ? 0.55 : 0;
  }

  /** The old page clears out while the music plays its fill. */
  leave(from: number, until: number) {
    this.leaveFrom = from;
    this.leaveUntil = until;
  }

  ripple(u: number, v: number, at: number) {
    this.U.uRip.value.set(u, v, at);
  }

  /** Seconds since the current page started. */
  pageTime(now: number) {
    return Math.max(0, now - this.pageStart);
  }

  /** True once the current page has said its thing (and it is not the last page). */
  waiting(now: number) {
    return this.cur >= 0 && this.cur < this.pages.length - 1 && this.pageTime(now) >= this.looks[this.cur].read;
  }

  private collapse(now: number): number {
    if (this.leaveFrom >= 0 && now >= this.leaveFrom) {
      const k = clamp01((now - this.leaveFrom) / Math.max(0.01, this.leaveUntil - this.leaveFrom));
      return 0.55 * k * k;
    }
    if (this.collapseAt < 0 || !this.collapseAmp) return 0;
    const ct = now - this.collapseAt;
    if (ct < 0) return 0;
    if (this.collapseAmp === 1) {
      if (ct < 0.1) return 0.55 + 0.45 * (ct / 0.1);
      return Math.max(0, Math.exp(-(ct - 0.1) * 7) * Math.cos((ct - 0.1) * 14));
    }
    return Math.max(0, this.collapseAmp * Math.exp(-ct * 7) * Math.cos(ct * 14));
  }

  /* ---------- per-page motion ---------- */

  private update(P: Page, t: number) {
    const U = this.U, PU = this.PU, lens = this.lens;
    switch (P.kind) {
      case 'cold':
        U.uDrawX.value = easeIO(t / 1.0) * 1.02;
        U.uLines.value = t < 1.5 ? 0.6 : Math.min(60, Math.floor(((t - 1.5) / 2.0) * 9) * 6.5);
        break;
      case 'year': U.uData.value = easeIO(t / 1.4); break;
      case 'words':
        U.uDash.value = t < 1.9 ? 1 : Math.max(0, 1 - (t - 1.9) * 3);
        U.uScroll.value = Math.min(t, 2) ** 2 * 6;
        if (t >= 2 && !this.flags.shown) { this.flags.shown = true; this.pour(P.value ?? ''); this.collapseAt = this.pageStart + 2; this.collapseAmp = 1; }
        break;
      case 'hour':
        U.uSweepOn.value = clamp01(t * 2);
        U.uSweepA.value = ((t / 2) * Math.PI * 2) % (Math.PI * 2);
        break;
      case 'lens':
        // The word exists only under the glass until the glass flies through the camera.
        if (t < 4) { const k = easeIO(t / 4); lens.position.set(-0.4 + 0.82 * k + Math.sin(t * 1.4) * 0.03, Math.sin(t * 2) * 0.02, 0.9); lens.scale.set(0.8, 0.8, 0.26); }
        else { const k = easeIO((t - 4) / 0.9); lens.position.set(0.42 - 0.42 * k, 0, 0.9 + 4.6 * k); }
        U.uLensOnly.value = t < 4 ? 1 : 1 - clamp01((t - 4) / 0.5);
        lens.visible = t < 4.9;
        break;
      case 'shatter':
        U.uDash.value = 1; U.uTint.value = 0;
        U.uScroll.value = t < 4 ? t * t * 9 : 144 + (t - 4) * 72;
        U.uN.value = 52 + Math.pow(clamp01(t / 4), 2) * 90;
        break;
      case 'persona':
        PU.uP.value = clamp01(t / 2.2);
        PU.uA.value = t < 2.6 ? 1 : Math.max(0, 1 - (t - 2.6) * 1.5);
        this.dust.visible = PU.uA.value > 0;
        U.uFieldA.value = t < 2.4 ? 0 : clamp01((t - 2.4) * 1.4);
        if (t >= 2.4 && !this.flags.shown) { this.flags.shown = true; this.pour(P.value ?? ''); }
        break;
      case 'final':
        lens.visible = true;
        lens.position.set(0.36 + Math.sin(t * 0.5) * 0.05, 0.16 + Math.cos(t * 0.6) * 0.03, 1.2);
        lens.scale.set(0.5, 0.5, 0.17);
        break;
      default:
        break;
    }
  }

  /* ---------- drawing ---------- */

  /** Advance to `now` and draw both canvases. `freezeT` pins the page clock (screenshots). */
  frame(now: number, freezeT: number | null = null) {
    const dt = Math.max(0, Math.min(0.05, now - this.lastNow));
    this.lastNow = now;
    if (this.cur >= 0) {
      const P = this.pages[this.cur];
      const t = freezeT ?? this.pageTime(now);
      const U = this.U;
      U.uTime.value = now; this.PU.uTime.value = now;
      U.uMix.value = Math.min(1, U.uMix.value + dt / 0.9);
      U.uModeMix.value = Math.min(1, U.uModeMix.value + dt / 1.2);
      U.uCollapse.value = this.collapse(now);
      this.update(P, t);
      if (this.lens.visible) {
        const proj = (v: THREE.Vector3) => { const p = v.clone().project(this.camera); return [p.x * 0.5 + 0.5, p.y * 0.5 + 0.5]; };
        const [lx, ly] = proj(this.lens.position);
        const [rx] = proj(this.lens.position.clone().add(new THREE.Vector3(0.5 * this.lens.scale.x, 0, 0)));
        this.lensUv = [lx, ly, Math.abs(rx - lx) * (9 / 16)];
        U.uLens.value.set(...this.lensUv);
      }
      this.renderer.render(this.scene, this.camera);
      this.drawOverlay(now, t);
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }

  /** Draw the finished frame into a 2D context (video export, PNG cards). */
  composite(ctx: CanvasRenderingContext2D) {
    ctx.drawImage(this.gl, 0, 0, ctx.canvas.width, ctx.canvas.height);
    ctx.drawImage(this.ov, 0, 0, ctx.canvas.width, ctx.canvas.height);
  }

  /** Plain text of a page, for screen readers. */
  textFor(n: number): string {
    const P = this.pages[n];
    if (P.kind === 'final') return `${this.data.final.title} ${this.data.final.stats.map(s => `${s.label}: ${s.value}.`).join(' ')}`;
    return [P.label, P.value?.replace(/\|/g, ' '), P.caption, P.sub, P.reveal, P.revealSub].filter(Boolean).join('. ');
  }

  private drawOverlay(now: number, t: number) {
    const ctx = this.octx, Wp = this.ov.width, Hp = this.ov.height, u = Wp / 100;
    const P = this.pages[this.cur], L = this.looks[this.cur];
    const fg = this.css(L.fg), bg = this.css(L.bg);
    ctx.clearRect(0, 0, Wp, Hp);
    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';
    ctx.fillStyle = fg;
    ctx.strokeStyle = fg;
    const leaving = this.leaveFrom >= 0 && now >= this.leaveFrom ? clamp01((now - this.leaveFrom) / 0.18) : 0;
    const fade = 1 - leaving;

    /* progress bars: fill while the page talks (live) or over its duration (export) */
    const n = this.pages.length, x0 = 5 * u, gap = u, bw = (90 * u - gap * (n - 1)) / n, by = 3.2 * u, bh = Math.max(1, 0.35 * u);
    const span = this.mode === 'export' ? this.durations?.[this.cur] ?? 1 : L.read;
    const waiting = this.mode === 'live' && this.waiting(now);
    for (let k = 0; k < n && !this.card; k++) {
      const x = x0 + k * (bw + gap);
      ctx.globalAlpha = 0.25;
      ctx.fillRect(x, by, bw, bh);
      const fill = k < this.cur ? 1 : k > this.cur ? 0 : span ? clamp01(t / span) : 1;
      if (fill > 0) {
        ctx.globalAlpha = k === this.cur && waiting ? 0.6 + 0.4 * Math.cos(now * Math.PI * 1.6) : 1;
        ctx.fillRect(x, by, bw * fill, bh);
      }
    }

    /* brand line and page number */
    const mono = (size: number, tracking: number, weight = 400): TextStyle => ({ family: MONO, weight, size, tracking, leading: 1.4 });
    const sans = (size: number, tracking: number, leading: number): TextStyle => ({ family: SANS, weight: 600, size, tracking, leading });
    ctx.globalAlpha = 0.7;
    setStyle(ctx, mono(2.3 * u, 0.22));
    ctx.fillText(`WRAIPPED · ${this.data.year}`, 6 * u, 7.4 * u);
    const idx = this.card ? 'READ BETWEEN THE LINES' : `${String(this.cur + 1).padStart(2, '0')} / ${n}`;
    ctx.fillText(idx, 94 * u - ctx.measureText(idx).width, 7.4 * u);

    /* the footer line: TAP when waiting (live), the site on every exported frame */
    if (this.mode === 'export') {
      ctx.globalAlpha = 0.75;
      setStyle(ctx, mono(2.2 * u, 0.24));
      const s = 'WRAIPPED.COM';
      ctx.fillText(s, (Wp - ctx.measureText(s).width) / 2, Hp - 3.2 * u - 2.2 * u);
    } else if (waiting) {
      ctx.globalAlpha = 0.15 + 0.75 * (0.5 + 0.5 * Math.sin(now * Math.PI * 1.66));
      setStyle(ctx, mono(2.2 * u, 0.24));
      ctx.fillText('TAP', (Wp - ctx.measureText('TAP').width) / 2, Hp - 3.2 * u - 2.2 * u);
    }

    /* swap-in animation: rise and fade, like the CSS version */
    const swapIn = (start: number) => { const k = easeOut((t - start) / 0.75); return { a: k * fade, dy: (1 - k) * 2.4 * u }; };

    /* label above the lines */
    if (P.label) {
      const st = sans(6.4 * u, -0.03, 1.06);
      setStyle(ctx, st);
      const { a, dy } = swapIn(0);
      ctx.globalAlpha = a;
      balance(ctx, P.label, 88 * u).forEach((line, i) => ctx.fillText(line, 6 * u, 0.11 * Hp + dy + i * st.size * st.leading));
    }

    /* the punchline under the lines, bottom-anchored */
    const revealed = P.kind === 'lens' && t >= 4;
    const main = revealed ? P.reveal ?? '' : P.caption;
    const sub = revealed ? P.revealSub : P.sub;
    if (main) {
      const st = sans(7.2 * u, -0.035, 1.04), sst = mono(2.6 * u, 0.04);
      sst.leading = 1.5;
      setStyle(ctx, st);
      const lines = balance(ctx, main, 88 * u);
      setStyle(ctx, sst);
      const subLines = sub ? wrap(ctx, sub, 88 * u) : [];
      const h = lines.length * st.size * st.leading + (subLines.length ? 2.2 * u + subLines.length * sst.size * sst.leading : 0);
      const top = Hp * (1 - 0.085) - h;
      const { a, dy } = swapIn(revealed ? 4 : L.capD);
      ctx.globalAlpha = a;
      setStyle(ctx, st);
      lines.forEach((line, i) => ctx.fillText(line, 6 * u, top + dy + i * st.size * st.leading));
      if (subLines.length) {
        setStyle(ctx, sst);
        ctx.globalAlpha = a * 0.85;
        const y0 = top + lines.length * st.size * st.leading + 2.2 * u;
        subLines.forEach((line, i) => ctx.fillText(line, 6 * u, y0 + dy + i * sst.size * sst.leading + (sst.size * (sst.leading - 1)) / 2));
      }
    }

    /* year: week and month ticks on their lines */
    if (P.kind === 'year') {
      const [b0, b1] = BAND;
      setStyle(ctx, mono(1.8 * u, 0.08));
      const tag = (text: string, w: number, right: boolean) => {
        const y = (1 - (b0 + (w / 52) * (b1 - b0))) * Hp;
        const tw = ctx.measureText(text).width, pad = 0.8 * u, th = 1.8 * u * 1.4;
        const x = right ? Wp - 2 * u - tw - 2 * pad : 2 * u;
        ctx.globalAlpha = 0.9 * clamp01(t / 0.4) * fade;
        ctx.fillStyle = bg; ctx.fillRect(x, y - th / 2, tw + 2 * pad, th);
        ctx.fillStyle = fg; ctx.globalAlpha *= 0.95;
        ctx.fillText(text, x + pad, y - th / 2 + 0.25 * u);
      };
      [0, 13, 26, 39, 51].forEach(w => tag(`W${String(w + 1).padStart(2, '0')}`, w, false));
      ['JAN', 'APR', 'JUL', 'OCT', 'DEC'].forEach((m, i) => tag(m, [0, 13, 26, 39, 49][i], true));
    }

    /* hour: a boxed note on the radar, with a leader line */
    if (P.kind === 'hour' && P.callout) {
      const a = clamp01((t - 1.2) / 0.5) * fade;
      setStyle(ctx, mono(2.4 * u, 0.12));
      const tw = ctx.measureText(P.callout).width, px = 1.6 * u, py = 0.8 * u, th = 2.4 * u * 1.3;
      const x = 0.5 * Wp, y = 0.27 * Hp, bwid = tw + 2 * px, bht = th + 2 * py;
      ctx.globalAlpha = a;
      ctx.fillStyle = bg; ctx.fillRect(x, y, bwid, bht);
      ctx.fillStyle = fg; ctx.lineWidth = Math.max(1, this.dpr);
      ctx.strokeRect(x, y, bwid, bht);
      ctx.fillText(P.callout, x + px, y + py + 0.3 * u);
      ctx.globalAlpha = a * 0.8;
      ctx.beginPath(); ctx.moveTo(0.62 * Wp, y + bht); ctx.lineTo(0.58 * Wp, 0.42 * Hp); ctx.stroke();
    }

    /* lens: a readout riding the rim of the glass */
    if (P.kind === 'lens' && this.lens.visible && t < 4) {
      const [lx, ly, lr] = this.lensUv, rp = lr * Hp;
      setStyle(ctx, mono(2.3 * u, 0.12));
      const s = 'LENS · 2.4×', tw = ctx.measureText(s).width;
      const x = lx < 0.5 ? lx * Wp + rp * 0.75 : lx * Wp - rp * 0.75 - tw;
      ctx.globalAlpha = 0.85 * clamp01(t / 0.5) * fade;
      ctx.fillText(s, x, (1 - ly) * Hp - rp * 1.02);
    }

    /* final poster: title on top, six numbers at the bottom */
    if (P.kind === 'final') {
      const tst = sans(9.6 * u, -0.045, 0.96);
      setStyle(ctx, tst);
      ctx.globalAlpha = clamp01(t / 0.8);
      balance(ctx, this.data.final.title, 88 * u).forEach((line, i) => ctx.fillText(line, 6 * u, 15 * u + i * tst.size * tst.leading));
      const stats = this.data.final.stats.slice(0, 6);
      const colW = (88 * u - 4 * u) / 3, rowH = 1.9 * u * 1.4 + 0.6 * u + 5 * u * 1.1, gapY = 4 * u;
      const rows = Math.ceil(stats.length / 3), gridTop = Hp - 20 * u - (rows * rowH + (rows - 1) * gapY);
      ctx.globalAlpha = clamp01((t - 0.6) / 0.8);
      stats.forEach((s, i) => {
        const x = 6 * u + (i % 3) * (colW + 2 * u), y = gridTop + Math.floor(i / 3) * (rowH + gapY);
        const a = ctx.globalAlpha;
        setStyle(ctx, mono(1.9 * u, 0.16));
        ctx.globalAlpha = a * 0.7;
        ctx.fillText(s.label.toUpperCase(), x, y, colW);
        ctx.globalAlpha = a;
        let size = 5 * u;
        setStyle(ctx, sans(size, -0.03, 1.1));
        while (ctx.measureText(s.value).width > colW && size > 2.6 * u) { size -= 0.2 * u; setStyle(ctx, sans(size, -0.03, 1.1)); }
        ctx.fillText(s.value, x, y + 1.9 * u * 1.4 + 0.6 * u);
      });
    }
    ctx.globalAlpha = 1;
  }

  dispose() {
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    for (const t of this.maps.values()) t.dispose();
  }
}
