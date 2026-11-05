// The force lab's gravity spheres: real pulls on evenly spread points; tides when asked.

import { describe, expect, it } from 'vitest';
import type { Vec3 } from '../src/shared/protocol';
import { gravitySpheres, spherePoints } from '../src/sim/labView';
import { dot3, len3, sub3 } from '../src/sim/math/vec';
import type { Body } from '../src/sim/physics';

const laws = { G: 1, massScale: 1, c: Infinity };
const body = (id: string, pos: Vec3, mass: number, radius = 20): Body => ({ id, pos, vel: [0, 0, 0], mass, radius });
const arrows = (s: ReturnType<typeof gravitySpheres>[number]) =>
  Array.from({ length: s.points.length / 3 }, (_, k) => ({ p: s.points.slice(k * 3, k * 3 + 3) as Vec3, v: s.vectors.slice(k * 3, k * 3 + 3) as Vec3 }));

describe('gravity spheres', () => {
  it('spreads its points evenly over the sphere', () => {
    const pts = spherePoints(160);
    for (const p of pts) expect(len3(p)).toBeCloseTo(1, 9);
    const nearest = pts.map((p, i) => Math.min(...pts.filter((_, j) => j !== i).map((q) => len3(sub3(p, q)))));
    expect(Math.min(...nearest) / Math.max(...nearest)).toBeGreaterThan(0.6);
  });

  it('a lone body with its own pull: every arrow points straight in, all the same length', () => {
    const [s] = gravitySpheres([body('a', [10, 20, 30], 1000)], laws, { around: ['a'], scale: 3, n: 160, own: true, tides: false });
    expect(s.radius).toBe(60);
    const lens = arrows(s).map(({ v }) => len3(v));
    for (const { p, v } of arrows(s)) {
      const out = sub3(p, s.center);
      expect(dot3(v, out) / (len3(v) * len3(out))).toBeCloseTo(-1, 9);
    }
    expect(Math.max(...lens) / Math.min(...lens)).toBeCloseTo(1, 9);
    expect(s.strongest).toBeCloseTo(1000 / 60 ** 2, 9);
  });

  it('without its own pull, a lone body shows nothing pulling; beside a heavy neighbour, every arrow leans to it', () => {
    const [lone] = gravitySpheres([body('a', [0, 0, 0], 1000)], laws, { around: ['a'], scale: 3, n: 80, own: false, tides: false });
    expect(lone.strongest).toBe(0);
    const [s] = gravitySpheres([body('a', [0, 0, 0], 10), body('h', [600, 0, 0], 1e6, 40)], laws, { around: ['a'], scale: 3, n: 160, own: false, tides: false });
    for (const { v } of arrows(s)) expect(v[0]).toBeGreaterThan(0);
  });

  it('tides: outward along the line to a heavy neighbour, inward across it', () => {
    const [s] = gravitySpheres([body('a', [0, 0, 0], 10), body('h', [600, 0, 0], 1e6, 40)], laws, { around: ['a'], scale: 3, n: 160, own: false, tides: true });
    let along = 0, across = 0;
    for (const { p, v } of arrows(s)) {
      const out = sub3(p, s.center);
      const c = out[0] / len3(out);
      if (Math.abs(c) > 0.95) {
        expect(dot3(v, out)).toBeGreaterThan(0);
        along++;
      }
      if (Math.abs(c) < 0.1) {
        expect(dot3(v, out)).toBeLessThan(0);
        across++;
      }
    }
    expect(along).toBeGreaterThan(0);
    expect(across).toBeGreaterThan(0);
  });
});
