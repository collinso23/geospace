// Close passes stepped finer: a pair of bodies in a close pass steps in halves, quarters, … of a
// tick, so a fast pass through a heavy body keeps its energy; everything else keeps the whole tick.

import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import type { Scenario } from '../src/shared/lab';
import type { Vec3 } from '../src/shared/protocol';
import { add3, len3, scale3, sub3 } from '../src/sim/math/vec';
import { CLOSE_PASS, RIM, accelAt, pairLevel, potentialAt, rimAccel, rimDepth, stepFree, type Body, type Laws, type Rim } from '../src/sim/physics';
import { scenarioSector } from '../src/sim/scenario';
import { World } from '../src/sim/world';

const file = (name: string) => JSON.parse(fs.readFileSync(path.resolve(__dirname, `../lab/scenarios/${name}.json`), 'utf8')) as Scenario;
const GAME: Laws = { G: 1, massScale: 0.15, c: Infinity };
const RIM_900: Rim = { edge: 900, width: RIM.width, depth: rimDepth(RIM.escape, Infinity), lobes: [] };

/** One velocity-Verlet step for everything at once: the step before close passes were stepped finer, kept here to compare. */
function wholeStep(bodies: Body[], sources: Body[], laws: Laws, dt: number, rim: Rim | null = null): void {
  const all = [...bodies, ...sources];
  const kick = (h: number) => {
    const a = bodies.map((b) => add3(accelAt(b.pos, all, laws, { exclude: b.id, radius: b.radius, vel: b.vel }), rimAccel(b.pos, rim)));
    bodies.forEach((b, i) => (b.vel = add3(b.vel, scale3(a[i], h))));
  };
  kick(dt / 2);
  for (const b of bodies) b.pos = add3(b.pos, scale3(b.vel, dt));
  kick(dt / 2);
}

function energy(bs: Body[], laws: Laws): number {
  let e = 0;
  for (const b of bs) e += 0.5 * b.mass * len3(b.vel) ** 2;
  for (let i = 0; i < bs.length; i++) for (let j = i + 1; j < bs.length; j++) e -= bs[i].mass * potentialAt(bs[i].pos, [bs[j]], laws, { radius: bs[i].radius });
  return e;
}
const momentum = (bs: Body[]) => bs.reduce<Vec3>((p, b) => add3(p, scale3(b.vel, b.mass)), [0, 0, 0]);

/** A scenario's sightings as free bodies, with its laws (the dense one: its heavy body shrunk to radius 10). */
function scene(name: string): { bodies: Body[]; laws: Laws } {
  const w = new World(scenarioSector(file(name)));
  return { laws: w.laws, bodies: w.sightingBodies().map((b) => ({ ...b, pos: [...b.pos] as Vec3, vel: [...b.vel] as Vec3 })) };
}
/** Run a scene for `ticks`, returning its energy's drift at the end and at worst along the way. */
function drift(name: string, ticks: number) {
  const { bodies, laws } = scene(name);
  const e0 = energy(bodies, laws);
  let worst = 0;
  for (let t = 0; t < ticks; t++) {
    stepFree(bodies, [], laws, 0.1);
    worst = Math.max(worst, Math.abs(energy(bodies, laws) - e0) / Math.abs(e0));
  }
  return { end: Math.abs(energy(bodies, laws) - e0) / Math.abs(e0), worst, bodies };
}
const body = (id: string, pos: Vec3, vel: Vec3, mass: number, radius: number): Body => ({ id, pos, vel, mass, radius });

describe('close passes stepped finer', () => {
  it('with no pair close, a step is exactly one Verlet step for everything', () => {
    const make = () => [
      body('a', [0, 0, 0], [0.5, 0, 0], 13000, 34),
      body('b', [600, 40, 0], [0, 0.4, 0], 60, 24),
      body('c', [-500, 0, 300], [0, 0, -0.6], 7000, 30),
      body('d', [100, -700, 0], [0.2, 0.3, 0], 40, 20),
    ];
    const ship = body('s', [50, 0, 0], [0, 0, 0], 6, 7);
    const a = make(), b = make();
    for (let t = 0; t < 200; t++) {
      for (let i = 0; i < a.length; i++) for (let j = i + 1; j < a.length; j++) expect(pairLevel(a[i], a[j], GAME, 0.1)).toBe(0);
      stepFree(a, [ship], GAME, 0.1, RIM_900);
      wholeStep(b, [ship], GAME, 0.1, RIM_900);
    }
    expect(a.map((x) => [x.pos, x.vel])).toEqual(b.map((x) => [x.pos, x.vel]));
    expect(a.every((x) => x.steps === 1)).toBe(true);
  });

  it('a fast fall through a heavy body’s middle keeps its energy: within 1e-4 after 3 minutes and after 30', () => {
    expect(drift('falls-from-above', 1800).end).toBeLessThan(1e-4);
    expect(drift('falls-from-above', 18000).end).toBeLessThan(1e-4);
  });

  it('a fall through a small, dense heavy body (which used to fling it away) stays within 1e-3 for 30 minutes', () => {
    const r = drift('dense-pass', 18000);
    expect(r.worst).toBeLessThan(1e-3);
    expect(Math.max(...r.bodies.map((b) => len3(b.pos)))).toBeLessThan(310);
  });

  it('every kick is between two bodies, equal and opposite: momentum stays exact through close passes', () => {
    const { bodies, laws } = scene('dense-pass');
    bodies[1].vel = [3, 0, 1];
    const p0 = momentum(bodies);
    const scale = bodies.reduce((s, b) => s + b.mass * (len3(b.vel) + 1), 0);
    for (let t = 0; t < 1800; t++) stepFree(bodies, [], laws, 0.1);
    expect(len3(sub3(momentum(bodies), p0)) / scale).toBeLessThan(1e-12);
  });

  it('a run reversed retraces itself: levels are chosen from both ends of each step', () => {
    for (const name of ['falls-from-above', 'dense-pass']) {
      const { bodies, laws } = scene(name);
      const start = bodies.map((b) => [...b.pos] as Vec3);
      for (let t = 0; t < 1200; t++) stepFree(bodies, [], laws, 0.1);
      for (const b of bodies) b.vel = scale3(b.vel, -1);
      for (let t = 0; t < 1200; t++) stepFree(bodies, [], laws, 0.1);
      expect(Math.max(...bodies.map((b, i) => len3(sub3(b.pos, start[i]))))).toBeLessThan(1e-6);
    }
  });

  it('a pair’s level follows its free-fall time, counts where drifting takes it, and never passes the finest', () => {
    const heavy = body('h', [0, 0, 0], [0, 0, 0], 13000, 34);
    expect(pairLevel(heavy, body('far', [800, 0, 0], [0, 0, 0], 60, 24), GAME, 0.1)).toBe(0);
    const near = pairLevel(heavy, body('near', [40, 0, 0], [0, 0, 0], 60, 24), GAME, 0.1);
    const tau = CLOSE_PASS.share * Math.sqrt(40 ** 3 / (13060));
    expect(near).toBe(Math.ceil(Math.log2(0.1 / tau)));
    // Far now, but drifting this step brings it close: the closer end counts.
    expect(pairLevel(heavy, body('coming', [300, 0, 0], [-2600, 0, 0], 60, 24), GAME, 0.1)).toBeGreaterThan(0);
    expect(pairLevel(body('x', [0, 0, 0], [0, 0, 0], 1e12, 1), body('y', [1, 0, 0], [0, 0, 0], 1e12, 1), GAME, 0.1)).toBe(CLOSE_PASS.finest);
    expect(pairLevel(heavy, body('near', [40, 0, 0], [0, 0, 0], 60, 24), { G: 0, massScale: 0.15, c: Infinity }, 0.1)).toBe(0);
  });

  it('only pairs of moving bodies are refined: a ship (a source) never is, and a body in open space takes one step', () => {
    const a = body('a', [0, 0, 0], [0, 0, 0], 60, 24), b = body('b', [500, 0, 0], [0, 0, 0], 60, 24);
    stepFree([a, b], [body('anchor', [5, 0, 0], [0, 0, 0], 1e6, 10)], GAME, 0.1);
    expect([a.steps, b.steps]).toEqual([1, 1]);
    const { bodies, laws } = scene('falls-from-above');
    let most = 1;
    for (let t = 0; t < 600; t++) {
      stepFree(bodies, [], laws, 0.1);
      most = Math.max(most, bodies[1].steps!);
    }
    expect(most).toBeGreaterThan(1);
    expect(most).toBeLessThanOrEqual(2 ** CLOSE_PASS.finest);
  });

  it('a sighting in the world records the steps it took', () => {
    const w = new World(scenarioSector(file('falls-from-above')));
    let most = 0;
    for (let t = 0; t < 600; t++) {
      w.step();
      most = Math.max(most, w.anomaly('an-l')!.steps ?? 0);
    }
    expect(most).toBeGreaterThan(1);
  });
});
