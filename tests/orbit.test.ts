// The force lab's orbit readout: Kepler's two-body orbits from position and velocity.

import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { twoBody, type OrbitBody } from '../src/client/lab/orbit';
import type { Scenario } from '../src/shared/lab';
import type { Vec3 } from '../src/shared/protocol';
import { cross3, dot3, len3, sub3 } from '../src/sim/math/vec';
import { scenarioSector } from '../src/sim/scenario';
import { World } from '../src/sim/world';

const heavy: OrbitBody = { pos: [0, 0, 0], vel: [0, 0, 0], mass: 1000, radius: 10 };
const light = (pos: Vec3, vel: Vec3): OrbitBody => ({ pos, vel, mass: 1, radius: 5 });
const mu = 1001;

describe('orbit estimate', () => {
  it('a circular orbit: closest and farthest are equal, one turn takes Kepler’s period, and it lies flat', () => {
    const v = Math.sqrt(mu / 100);
    const e = twoBody(light([100, 0, 0], [0, 0, v]), heavy, 1);
    expect(e?.kind).toBe('held');
    if (e?.kind !== 'held') return;
    expect(e.closest).toBeCloseTo(100, 6);
    expect(e.farthest).toBeCloseTo(100, 6);
    expect(e.period).toBeCloseTo(2 * Math.PI * Math.sqrt(100 ** 3 / mu), 6);
    expect(e.tilt).toBeCloseTo(0, 6);
  });

  it('an orbit over the top reads tilted 90°, and an elliptical one has the right ends', () => {
    const v = Math.sqrt(mu / 100) * 1.2; // faster than circular: 100 is the closest point
    const e = twoBody(light([100, 0, 0], [0, v, 0]), heavy, 1);
    expect(e?.kind).toBe('held');
    if (e?.kind !== 'held') return;
    expect(e.tilt).toBeCloseTo(90, 6);
    expect(e.closest).toBeCloseTo(100, 6);
    // Vis-viva: a = 1/(2/r − v²/μ); farthest = 2a − closest.
    const a = 1 / (2 / 100 - (v * v) / mu);
    expect(e.farthest).toBeCloseTo(2 * a - 100, 6);
  });

  it('a fast pass is escaping, with its closest pass and the speed it leaves at', () => {
    const v = 2 * Math.sqrt((2 * mu) / 100);
    const e = twoBody(light([100, 0, 0], [0, 0, v]), heavy, 1);
    expect(e?.kind).toBe('escaping');
    if (e?.kind !== 'escaping') return;
    expect(e.closest).toBeCloseTo(100, 6);
    expect(e.leaving).toBeCloseTo(Math.sqrt(v * v - (2 * mu) / 100), 6);
  });

  it('inside the other body there is no estimate; at rest above it, it falls straight through and back', () => {
    expect(twoBody(light([5, 0, 0], [0, 1, 0]), heavy, 1)?.kind).toBe('inside');
    const e = twoBody(light([0, 300, 0], [0, 0, 0]), heavy, 1);
    expect(e).toMatchObject({ kind: 'straight', bound: true });
    if (e?.kind === 'straight') expect(e.farthest).toBeCloseTo(300, 6);
  });

  it('agrees with the period two-body-orbit.json measures', () => {
    const s = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../lab/scenarios/two-body-orbit.json'), 'utf8')) as Scenario;
    const w = new World(scenarioSector(s));
    const body = (id: string): OrbitBody => {
      const a = w.anomaly(id)!;
      return { pos: [...a.pos] as Vec3, vel: [...a.vel] as Vec3, mass: a.mass, radius: a.def.radius };
    };
    const e = twoBody(body('an-s'), body('an-t'), w.laws.G);
    expect(e?.kind).toBe('held');
    // The time to sweep a full turn, measured as the scenario test does.
    const rel = () => sub3(w.anomaly('an-s')!.pos, w.anomaly('an-t')!.pos);
    const n = cross3(rel(), sub3(w.anomaly('an-s')!.vel, w.anomaly('an-t')!.vel));
    let swept = 0, ticks = 0, prev = rel();
    while (swept < 2 * Math.PI && ticks < 5000) {
      w.step();
      ticks++;
      const now = rel();
      const c = cross3(prev, now);
      swept += Math.sign(dot3(c, n)) * Math.atan2(len3(c), dot3(prev, now));
      prev = now;
    }
    if (e?.kind === 'held') expect(Math.abs(ticks * 0.1 - e.period) / e.period).toBeLessThan(0.02);
  });
});
