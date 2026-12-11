/**
 * The conductor keeps one beat grid for the whole story. Pages change on a beat, never mid-step,
 * and the music plays a fill over the last beat of the old page so the new one lands on the downbeat.
 * The same conductor drives live playback (taps) and video export (a fixed plan), so both sound identical.
 */
import { Music, STEP, type Section } from './score';

export interface PageEntry {
  n: number;
  /** Audio-clock time the page starts. */
  at: number;
}

export interface PageLeave {
  /** When the old page starts to clear out (the fill begins). */
  from: number;
  /** When the next page lands. */
  until: number;
}

export class Conductor {
  /** Next global sixteenth to schedule. */
  g = 0;
  /** Time of step `g`. */
  nextTime: number;
  readonly entries: PageEntry[] = [];
  readonly leaves: PageLeave[] = [];
  private cur: number;
  private entryG = 0;
  private q0 = 0;
  private pending: { n: number; at: number } | null = null;

  constructor(private readonly sections: Section[], private readonly music: Music | null, startTime: number, startPage = 0) {
    this.nextTime = startTime;
    this.cur = startPage;
    this.entries.push({ n: startPage, at: startTime });
  }

  /** The page that is playing, or about to land if a change is pending. */
  get target(): number {
    return this.pending?.n ?? this.cur;
  }

  private timeOf(step: number) {
    return this.nextTime + (step - this.g) * STEP;
  }

  /**
   * Ask for page n. It lands on the next beat that leaves room for at least two sixteenths of fill,
   * or on the next eighth when the beat is too far away, so a tap is answered within 0.25 to 0.5 s.
   * Asking again while a change is pending just moves the target.
   */
  request(n: number): PageLeave | null {
    n = Math.max(0, Math.min(this.sections.length - 1, n));
    if (this.pending) { this.pending.n = n; return null; }
    if (n === this.cur) return null;
    const from = this.g;
    let at = Math.ceil((from + 2) / 4) * 4;
    if (at - from > 4) at = Math.ceil((from + 2) / 2) * 2;
    this.pending = { n, at };
    this.music?.fill(this.sections[this.cur], this.sections[n], this.timeOf(from), at - from);
    const leave = { from: this.timeOf(from), until: this.timeOf(at) };
    this.leaves.push(leave);
    return leave;
  }

  /** Schedule every sixteenth that starts before `until`. */
  pump(until: number) {
    while (this.nextTime < until) {
      if (this.pending && this.g === this.pending.at) {
        this.cur = this.pending.n;
        this.entryG = this.g;
        this.q0 = this.g % 16;
        this.entries.push({ n: this.cur, at: this.nextTime });
        this.pending = null;
      }
      this.music?.schedule(this.sections[this.cur], this.g - this.entryG, this.g, this.q0, this.nextTime);
      this.g++;
      this.nextTime += STEP;
    }
  }
}
