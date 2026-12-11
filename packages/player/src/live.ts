/**
 * Live playback: the stage on screen, the score on the speakers, taps and keys in between.
 * The AudioContext clock is the master: pictures follow the music, never the other way round.
 */
import type { Wrapped } from '@wraipped/core';
import { Conductor } from './conductor';
import { sectionsFor } from './looks';
import { Music } from './score';
import { Stage } from './stage';

export interface LiveOptions {
  /** Created inside the tap that started playback, or browsers keep it muted. Null plays silently. */
  audio: AudioContext | null;
  /** Open at page n. */
  start?: number;
  /** Pin every page's clock at t seconds (screenshots and tests). */
  freezeAt?: number | null;
  /** Called whenever a new page lands. */
  onChange?: (n: number, total: number) => void;
}

export interface LiveHandle {
  readonly total: number;
  readonly stage: Stage;
  current(): number;
  next(): void;
  prev(): void;
  goTo(n: number): void;
  muted(): boolean;
  setMuted(m: boolean): void;
  pause(): void;
  resume(): void;
  destroy(): void;
}

/** Mounts into a 9:16 element (the "screen"). Throws if WebGL is unavailable. */
export function mountLive(screen: HTMLElement, data: Wrapped, opts: LiveOptions): LiveHandle {
  const stage = new Stage({ data, mode: 'live' });
  stage.gl.className = 'wx-gl';
  stage.ov.className = 'wx-ov';
  stage.ov.setAttribute('aria-hidden', 'true');
  stage.gl.setAttribute('aria-hidden', 'true');
  const live = document.createElement('p');
  live.className = 'wx-sr';
  live.setAttribute('aria-live', 'polite');
  screen.append(stage.gl, stage.ov, live);
  screen.tabIndex = 0;
  screen.setAttribute('role', 'region');
  screen.setAttribute('aria-label', 'Your Wraipped. Use the arrow keys or tap to move between pages.');

  let ctx = opts.audio;
  let music: Music | null = null;
  if (ctx) {
    try { music = new Music(ctx); } catch { ctx = null; }
  }
  let offset = 0, pausedAt: number | null = null, isMuted = !music;
  const now = () => (ctx ? ctx.currentTime : (pausedAt ?? performance.now() / 1000) - offset);
  const pause = () => { if (ctx) void ctx.suspend(); else if (pausedAt === null) pausedAt = performance.now() / 1000; };
  const resume = () => { if (ctx) void ctx.resume(); else if (pausedAt !== null) { offset += performance.now() / 1000 - pausedAt; pausedAt = null; } };

  const total = data.pages.length;
  const start = Math.max(0, Math.min(total - 1, opts.start ?? 0));
  const conductor = new Conductor(sectionsFor(data.pages), music, now() + 0.12, start);
  let applied = 0, leavesApplied = 0;

  /* ---------- frame loop ---------- */
  let raf = 0;
  const resize = () => {
    const r = screen.getBoundingClientRect();
    stage.setSize(Math.max(1, r.width), Math.max(1, r.height), Math.min(2, window.devicePixelRatio || 1));
  };
  const ro = new ResizeObserver(resize);
  ro.observe(screen);
  resize();

  const frame = () => {
    const tNow = now();
    conductor.pump(tNow + (music ? 0.12 : 0));
    while (leavesApplied < conductor.leaves.length) { const l = conductor.leaves[leavesApplied++]; stage.leave(l.from, l.until); }
    while (applied < conductor.entries.length && conductor.entries[applied].at <= tNow + 0.001) {
      const e = conductor.entries[applied++];
      stage.enter(e.n, e.at);
      live.textContent = stage.textFor(e.n);
      screen.style.background = stage.css(stage.looks[e.n].bg);
      screen.style.color = stage.css(stage.looks[e.n].fg);
      screen.classList.toggle('wx-final', e.n === total - 1);
      opts.onChange?.(e.n, total);
    }
    stage.frame(tNow, opts.freezeAt ?? null);
    screen.classList.toggle('wx-waiting', stage.waiting(tNow));
    raf = requestAnimationFrame(frame);
  };
  // Keeps the music scheduled when the tab is in the background and rAF slows down.
  const pumpTimer = music ? window.setInterval(() => conductor.pump(now() + 0.12), 25) : 0;
  raf = requestAnimationFrame(frame);

  /* ---------- input: tap right to go on, left edge to go back, hold to pause ---------- */
  const go = (n: number) => { conductor.request(n); };
  let downAt = 0, downX = 0, downY = 0, holding = false;
  const onDown = (e: PointerEvent) => {
    if ((e.target as Element).closest('[data-notap]')) return;
    downAt = performance.now(); downX = e.clientX; downY = e.clientY;
    const r = screen.getBoundingClientRect();
    stage.ripple((e.clientX - r.left) / r.width, 1 - (e.clientY - r.top) / r.height, now());
    window.setTimeout(() => { if (downAt && performance.now() - downAt >= 250) { holding = true; pause(); } }, 260);
  };
  const onUp = (e: PointerEvent) => {
    if (!downAt) return;
    const moved = Math.hypot(e.clientX - downX, e.clientY - downY);
    downAt = 0;
    if (holding) { holding = false; resume(); return; }
    if (moved > 12) return;
    const r = screen.getBoundingClientRect();
    go(conductor.target + (downX - r.left < r.width * 0.3 ? -1 : 1));
  };
  const onKey = (e: KeyboardEvent) => {
    if ((e.target as HTMLElement)?.closest?.('input, textarea, select, dialog')) return;
    if (e.key === 'ArrowRight' || e.key === ' ' || e.key === 'Enter') { e.preventDefault(); go(conductor.target + 1); }
    if (e.key === 'ArrowLeft') { e.preventDefault(); go(conductor.target - 1); }
  };
  screen.addEventListener('pointerdown', onDown);
  window.addEventListener('pointerup', onUp);
  window.addEventListener('keydown', onKey);

  return {
    total,
    stage,
    current: () => stage.cur,
    next: () => go(conductor.target + 1),
    prev: () => go(conductor.target - 1),
    goTo: go,
    muted: () => isMuted,
    setMuted(m: boolean) {
      if (!music || !ctx) return;
      isMuted = m;
      music.out.gain.setTargetAtTime(m ? 0 : 0.9, ctx.currentTime, 0.05);
    },
    pause,
    resume,
    destroy() {
      cancelAnimationFrame(raf);
      clearInterval(pumpTimer);
      ro.disconnect();
      screen.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('keydown', onKey);
      void ctx?.close();
      stage.dispose();
      stage.gl.remove(); stage.ov.remove(); live.remove();
    },
  };
}
