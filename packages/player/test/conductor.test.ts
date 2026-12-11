import { describe, expect, it } from 'vitest';
import { Conductor } from '../src/conductor';
import { SHAPES, STEP, type Section } from '../src/score';

const sections: Section[] = (['cold', 'year', 'conv', 'card', 'persona'] as const).map((key, k) => ({ key, k, ...SHAPES[key] }));

describe('conductor', () => {
  it('lands every page change on the grid, between 0.25 and 0.5 s after the tap', () => {
    for (let tap = 0.3; tap < 4.3; tap += 0.07) {
      const c = new Conductor(sections, null, 0, 0);
      c.pump(tap);
      const leave = c.request(1)!;
      c.pump(tap + 2);
      const landed = c.entries[1].at;
      expect(landed).toBeCloseTo(leave.until);
      expect(Math.abs(landed / (2 * STEP) - Math.round(landed / (2 * STEP)))).toBeLessThan(1e-9); // on an eighth
      expect(landed - leave.from).toBeGreaterThanOrEqual(2 * STEP - 1e-9);
      expect(landed - tap).toBeLessThanOrEqual(0.5 + STEP + 1e-9);
    }
  });

  it('prefers the beat when it is close', () => {
    const c = new Conductor(sections, null, 0, 0);
    c.pump(1.01); // next step is 9 (1.125 s); the beat at step 12 is 3 steps away
    expect(c.request(2)!.until).toBeCloseTo(1.5);
  });

  it('moves the target when tapped again during a change, without a second fill', () => {
    const c = new Conductor(sections, null, 0, 0);
    c.pump(2.01);
    c.request(1);
    expect(c.request(2)).toBeNull();
    c.pump(4);
    expect(c.entries.map(e => e.n)).toEqual([0, 2]);
    expect(c.leaves).toHaveLength(1);
  });

  it('ignores a request for the page already playing and clamps out-of-range pages', () => {
    const c = new Conductor(sections, null, 0, 0);
    c.pump(1);
    expect(c.request(0)).toBeNull();
    c.request(99);
    c.pump(3);
    expect(c.entries.at(-1)!.n).toBe(sections.length - 1);
  });
});
