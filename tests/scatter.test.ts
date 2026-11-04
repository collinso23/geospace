// The force lab's Scatter: seeded, inside the sector, clear of everything, weights in range.

import { describe, expect, it } from 'vitest';
import { scatter, type ScatterOptions } from '../src/client/lab/scatter';
import { weightFactor } from '../src/client/lab/weight';
import { dist3, len3 } from '../src/sim/math/vec';

const base: ScatterOptions = {
  count: 20, lightest: 0.5, heaviest: 4, seed: 'scatter-test', drift: false, sectorRadius: 1400,
  ships: [[0, 0, 0]], taken: [{ pos: [200, 0, 0], radius: 30 }], ids: new Set(['an-s1']),
};

describe('scatter', () => {
  it('the same seed gives the same scatter; another seed, another', () => {
    expect(scatter(base)).toEqual(scatter(base));
    expect(scatter({ ...base, seed: 'other' })).not.toEqual(scatter(base));
  });

  it('every object is inside the sector, clear of the ships, of what was there and of each other', () => {
    const out = scatter(base);
    expect(out).toHaveLength(20);
    for (const a of out) {
      expect(len3(a.pos) + a.radius).toBeLessThanOrEqual(base.sectorRadius + 1e-6);
      expect(dist3(a.pos, [0, 0, 0])).toBeGreaterThanOrEqual(a.radius + 60);
      expect(dist3(a.pos, [200, 0, 0])).toBeGreaterThanOrEqual(2 * Math.max(a.radius, 30));
    }
    for (let i = 0; i < out.length; i++)
      for (let j = i + 1; j < out.length; j++) expect(dist3(out[i].pos, out[j].pos)).toBeGreaterThanOrEqual(2 * Math.max(out[i].radius, out[j].radius));
    // Through the whole ball, not a flat disc.
    expect(Math.max(...out.map((a) => Math.abs(a.pos[1])))).toBeGreaterThan(200);
  });

  it('every weight is within the range, against its kind at catalogue size; ids are new', () => {
    const out = scatter(base);
    for (const a of out) {
      const f = weightFactor(a);
      expect(f).toBeGreaterThanOrEqual(0.5 * 0.999);
      expect(f).toBeLessThanOrEqual(4 * 1.001);
      expect(a.size).toBe(a.radius);
    }
    expect(new Set(out.map((a) => a.id)).size).toBe(out.length);
    expect(out.some((a) => a.id === 'an-s1')).toBe(false);
  });

  it('one more object keeps the first ones as they were', () => {
    expect(scatter({ ...base, count: 21 }).slice(0, 20)).toEqual(scatter(base));
  });

  it('drifting objects move at the game’s arrival speeds; at rest otherwise', () => {
    for (const a of scatter({ ...base, drift: true })) {
      expect(len3(a.vel!)).toBeGreaterThanOrEqual(0.5 - 0.01);
      expect(len3(a.vel!)).toBeLessThanOrEqual(1 + 0.01);
    }
    expect(scatter(base).every((a) => a.vel === undefined)).toBe(true);
  });
});
