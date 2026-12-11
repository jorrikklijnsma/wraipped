/**
 * Canvas text: the story's words are drawn into the frame, not laid over it in HTML,
 * so a downloaded video or card looks exactly like the screen.
 */

export const SANS = '"Inter Tight", system-ui, sans-serif';
export const MONO = '"Geist Mono", ui-monospace, monospace';

export interface TextStyle {
  family: string;
  weight: number;
  /** Font size in pixels. */
  size: number;
  /** Letter spacing in em. */
  tracking: number;
  /** Line height as a multiple of the size. */
  leading: number;
}

type Ctx = CanvasRenderingContext2D & { letterSpacing?: string };

export function setStyle(ctx: Ctx, st: TextStyle) {
  ctx.font = `${st.weight} ${st.size}px ${st.family}`;
  if ('letterSpacing' in ctx) ctx.letterSpacing = `${(st.tracking * st.size).toFixed(2)}px`;
}

const width = (ctx: Ctx, s: string) => ctx.measureText(s).width;

/** Greedy word wrap. Words longer than the line are kept whole. */
export function wrap(ctx: Ctx, text: string, max: number): string[] {
  const out: string[] = [];
  for (const para of text.split('\n')) {
    let line = '';
    for (const word of para.split(/\s+/).filter(Boolean)) {
      const next = line ? `${line} ${word}` : word;
      if (line && width(ctx, next) > max) { out.push(line); line = word; } else line = next;
    }
    out.push(line);
  }
  return out;
}

/** Same number of lines as a greedy wrap, but as even as possible (like CSS text-wrap: balance). */
export function balance(ctx: Ctx, text: string, max: number): string[] {
  const greedy = wrap(ctx, text, max);
  if (greedy.length < 2) return greedy;
  let lo = max / greedy.length, hi = max;
  for (let i = 0; i < 12; i++) {
    const mid = (lo + hi) / 2;
    if (wrap(ctx, text, mid).length > greedy.length) lo = mid; else hi = mid;
  }
  return wrap(ctx, text, hi);
}
