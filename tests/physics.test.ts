// Real vacuum gravity: the textbook results the physics must reproduce.

import { describe, expect, it } from 'vitest';
import { CLASSIC, SECTOR_01_RECIPE } from '../src/content/recipes';
import { settingOf } from '../src/sim/recipe';
import { LAWS_01, START_FLEET } from '../src/content/sector01';
import { createModel } from '../src/sim/anomalies/create';
import type { AnomalyDef } from '../src/sim/anomalies/spec';
import { dist3, len3 } from '../src/sim/math/vec';
import { accelAt, anomalyMass, potentialAt, stepFree, type Body, type Laws } from '../src/sim/physics';
import { World, type SectorDef } from '../src/sim/world';

const LAWS: Laws = { G: 1, massScale: 1, c: Infinity };
const body = (id: string, pos: [number, number, number], vel: [number, number, number], mass: number, radius = 1): Body => ({ id, pos, vel, mass, radius });
const momentum = (bs: Body[]) => [0, 1, 2].map((k) => bs.reduce((s, b) => s + b.mass * b.vel[k], 0));
function energy(bs: Body[], laws: Laws): number {
  let e = 0;
  for (const b of bs) e += 0.5 * b.mass * (b.vel[0] ** 2 + b.vel[1] ** 2 + b.vel[2] ** 2);
  for (let i = 0; i < bs.length; i++) for (let j = i + 1; j < bs.length; j++) e -= (laws.G * bs[i].mass * bs[j].mass) / dist3(bs[i].pos, bs[j].pos);
  return e;
}

describe('Newtonian gravity', () => {
  it('pulls as G·M/r² toward the mass', () => {
    const a = accelAt([100, 0, 0], [body('m', [0, 0, 0], [0, 0, 0], 5000, 10)], LAWS);
    expect(a[0]).toBeCloseTo(-0.5, 12);
    expect(a[1]).toBe(0);
  });

  it('adds up: two masses pull as the sum of each', () => {
    const m1 = body('a', [0, 0, 0], [0, 0, 0], 3000, 5), m2 = body('b', [50, 80, -20], [0, 0, 0], 7000, 5);
    const p: [number, number, number] = [120, -30, 40];
    const both = accelAt(p, [m1, m2], LAWS), one = accelAt(p, [m1], LAWS), two = accelAt(p, [m2], LAWS);
    for (const k of [0, 1, 2]) expect(both[k]).toBeCloseTo(one[k] + two[k], 12);
  });

  it('falls off toward the centre inside a body, continuous at its surface', () => {
    const m = [body('m', [0, 0, 0], [0, 0, 0], 8000, 20)];
    const at = (r: number) => len3(accelAt([r, 0, 0], m, LAWS));
    expect(at(20 - 1e-9)).toBeCloseTo(at(20 + 1e-9), 6);
    expect(at(10)).toBeCloseTo(at(20) / 2, 9);
    expect(at(0)).toBe(0);
    expect(potentialAt([20 - 1e-9, 0, 0], m, LAWS)).toBeCloseTo(potentialAt([20 + 1e-9, 0, 0], m, LAWS), 6);
  });

  it('action and reaction: a small body inside a big one pulls it exactly as hard as it is pulled', () => {
    // A ship-sized body deep inside an anomaly-sized one, both free: their shared centre stays put.
    const bs = [body('big', [0, 0, 0], [0, 0, 0], 30000, 34), body('ship', [12, 3, 0], [0, 0, 4], 15, 4.5)];
    const total = 30015;
    const centre = () => [0, 1, 2].map((k) => (bs[0].mass * bs[0].pos[k] + bs[1].mass * bs[1].pos[k]) / total);
    const c0 = centre();
    for (let i = 0; i < 2000; i++) stepFree(bs, [], LAWS, 0.1);
    const c1 = centre();
    // The shared centre moves only as the starting momentum says: 15 × 4 / 30015 units a second.
    const drift = [0, 0, (15 * 4 * 200) / total];
    for (const k of [0, 1, 2]) expect(Math.abs(c1[k] - c0[k] - drift[k])).toBeLessThan(1e-6);
    for (const k of [0, 1, 2]) expect(Math.abs(momentum(bs)[k] - 15 * [0, 0, 4][k])).toBeLessThan(1e-6);
    // The big one barely moves: the ship weighs 1/2000 of it.
    expect(len3(bs[0].pos)).toBeLessThan(0.5);
  });

  it('a circular orbit keeps Kepler\'s period', () => {
    const M = 20000, r = 150;
    const bs = [body('star', [0, 0, 0], [0, 0, 0], M, 20), body('moon', [r, 0, 0], [0, 0, Math.sqrt(M / r)], 1e-9)];
    const expected = 2 * Math.PI * Math.sqrt((r * r * r) / M);
    let t = 0, angle = 0, last = 0;
    while (angle < 2 * Math.PI && t < 10 * expected) {
      stepFree(bs, [], LAWS, 0.1);
      t += 0.1;
      const a = Math.atan2(bs[1].pos[2], bs[1].pos[0]);
      angle += ((a - last + 3 * Math.PI) % (2 * Math.PI)) - Math.PI;
      last = a;
    }
    expect(Math.abs(t - expected) / expected).toBeLessThan(0.005);
  });

  it('two bodies keep their momentum, and their energy stays bounded over 100 orbits', () => {
    const bs = [body('a', [-60, 0, 0], [0, 0, -6], 9000, 10), body('b', [60, 0, 0], [0, 0, 6], 9000, 10)];
    const p0 = momentum(bs), e0 = energy(bs, LAWS);
    let worst = 0;
    for (let i = 0; i < 100 * 620; i++) {
      stepFree(bs, [], LAWS, 0.1);
      if (i % 400 === 0) worst = Math.max(worst, Math.abs((energy(bs, LAWS) - e0) / e0));
    }
    const p1 = momentum(bs);
    for (const k of [0, 1, 2]) expect(Math.abs(p1[k] - p0[k])).toBeLessThan(1e-6);
    expect(worst).toBeLessThan(1e-3);
  });

  it('is deterministic', () => {
    const run = () => {
      const bs = [body('a', [0, 0, 0], [0, 1, 0], 9000, 10), body('b', [200, 0, 30], [0, 0, 3], 4000, 10), body('c', [-150, 40, 0], [2, 0, 0], 6000, 10)];
      for (let i = 0; i < 3000; i++) stepFree(bs, [], LAWS, 0.1);
      return JSON.stringify(bs);
    };
    expect(run()).toBe(run());
  });
});

describe('what anomalies weigh', () => {
  const model = (i: number) => createModel({ id: 'x', ...settingOf(SECTOR_01_RECIPE[i]), pos: [0, 0, 0] });
  const series = (i: number) => {
    const m = model(i);
    const es: number[] = [];
    for (let t = 0; t < 300; t++) {
      m.advance(0.1);
      if (t % 10 === 0) es.push(m.energy());
    }
    return es;
  };
  it('rigid shapes, tori and the loop weigh the same at every moment; chaotic flows rise and fall', () => {
    SECTOR_01_RECIPE.forEach((e, i) => {
      const es = series(i);
      const spread = (Math.max(...es) - Math.min(...es)) / Math.max(...es);
      if (e.family === 'ringFlow' || e.family === 'triadFlow') expect(spread).toBeGreaterThan(0.05);
      else expect(spread).toBeLessThan(1e-9);
    });
  });

  it('a rigid shape\'s rotational energy is (ω₁² + ω₂²)/4 per unit size', () => {
    const i = SECTOR_01_RECIPE.indexOf(CLASSIC.tesseract);
    const { omega1, omega2 } = settingOf(CLASSIC.tesseract).params;
    expect(model(i).energy()).toBeCloseTo((omega1 ** 2 + omega2 ** 2) / 4, 9);
  });

  it('weight grows with size³', () => {
    expect(anomalyMass(0.03, 20, LAWS_01) * 8).toBeCloseTo(anomalyMass(0.03, 40, LAWS_01), 9);
  });
});

describe('sightings in a vacuum', () => {
  const def = (id: string, pos: [number, number, number], generator: AnomalyDef['generator'] = 'ringFlow', params: Record<string, number> = { N: 5, F: 8 }): AnomalyDef => ({ id, generator, params, pos, radius: 34 });
  const sector = (anomalies: AnomalyDef[], laws?: Laws): SectorDef => ({ id: 'vac', name: 'Vacuum', seed: 'vac', radius: 1400, units: START_FLEET, anomalies, landmarks: [], ...(laws ? { laws } : {}) });

  it('pull on each other and fall together from rest', () => {
    const w = new World(sector([def('an-a', [300, 0, 0]), def('an-b', [-300, 0, 0])], LAWS_01));
    const d0 = dist3(w.anomalies[0].pos, w.anomalies[1].pos);
    for (let i = 0; i < 600; i++) w.step();
    expect(dist3(w.anomalies[0].pos, w.anomalies[1].pos)).toBeLessThan(d0 - 1);
    // Equal and opposite: neither is singled out.
    expect(w.anomalies[0].pos[0]).toBeCloseTo(-w.anomalies[1].pos[0], 0);
  });

  it('stay put without gravity (the test fixtures)', () => {
    const w = new World(sector([def('an-a', [300, 0, 0]), def('an-b', [-300, 0, 0])]));
    for (let i = 0; i < 100; i++) w.step();
    expect(w.anomalies[0].pos).toEqual([300, 0, 0]);
  });

  it('one that reaches the edge is turned back, never lost, and that is said once', () => {
    const w = new World(sector([def('an-a', [3490, 0, 0], 'mirrorShape', { mirrors: 4, m1: 3, m2: 3, m3: 3, off: 1, omega1: 0.35, omega2: 0.21 })], LAWS_01));
    const a = w.anomalies[0];
    a.vel = [40, 0, 0];
    a.detected = true;
    a.designation = 'α';
    for (let i = 0; i < 400; i++) w.step();
    expect(w.edge).toBe(3500);
    expect(a.faded).toBe(false);
    expect(len3(a.pos)).toBeLessThan(3500);
    expect(a.vel[0]).toBeLessThan(-35);
    expect(w.events.filter((e) => e.type === 'edge_bounce' && e.refs.anomalyId === 'an-a')).toHaveLength(1);
    expect(w.fieldNotes.map((n) => n.id)).toContain('edge-1');
  });
});
