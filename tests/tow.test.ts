// The Anchor's tow (build order step 10b): its Place with a destination. The gravity tractor pulls a
// sighting toward a target at up to 6 u/s, brakes in time and holds it there; into orbit, it brings it
// onto a round orbit about a sighting the player has weighed (the orbit's speed comes from that
// weighing), circles out and lets go. A heavy sighting costs far more charge. Nothing reads a hidden
// weight.

import { describe, expect, it } from 'vitest';
import type { Scenario } from '../src/shared/lab';
import type { Vec3 } from '../src/shared/protocol';
import { companionsOf } from '../src/sim/orbits';
import { scenarioSector } from '../src/sim/scenario';
import { TOW } from '../src/sim/units';
import { buildSnapshot } from '../src/sim/visibility';
import { World } from '../src/sim/world';

const ring = { generator: 'ringFlow', params: { N: 5, F: 8.5 }, radius: 34 };
const tess = { generator: 'mirrorShape', params: { mirrors: 4, m1: 4, m2: 3, m3: 3, off: 1, omega1: 0.27, omega2: 0.19 }, radius: 24 };
const laws = { G: 1, massScale: 0.15, c: 100 };
const d = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

function world(anomalies: Scenario['anomalies'], anchorAt: Vec3): World {
  const w = new World(scenarioSector({ name: 'tow', laws, edge: 1e6, anomalies, units: [{ id: 'anc-1', kind: 'anchor', pos: anchorAt }] }));
  w.step();
  return w;
}
/** Steps until `done` or `ticks` run out; the tick it stopped at. */
function until(w: World, ticks: number, done: () => boolean): number {
  for (let t = 0; t < ticks; t++) {
    w.step();
    if (done()) return t;
  }
  return ticks;
}
/** The player's own weighing of a sighting, as a Gravimeter would leave it. */
function weighed(w: World, id: string, value: number): void {
  const an = w.anomaly(id)!;
  an.evidence = { ...an.evidence, mass: { value, sigma: 50, orbits: 1, observationId: 'obs-test', confidence: 1, grade: 'good', reasons: [] } };
}

describe('the Anchor’s tow to a point', () => {
  it('pulls a light sighting there at up to 6 u/s, brings it to rest and holds its place', () => {
    const w = world([{ id: 'an', ...tess, pos: [0, 0, 0] }], [-80, 0, 0]);
    // Not weighed, it can't say what the tow will cost, and says so (step 11e).
    expect(w.submit({ type: 'tow', unitId: 'anc-1', anomalyId: 'an', target: [600, 0, 0] })).toEqual({ ok: true, note: `${w.anomaly('an')!.designation} isn't weighed, so what the tow takes of Anchor's charge can't be told: a heavy sighting can run it dry before it gets there, and out of charge it lets go.` });
    let top = 0;
    until(w, 4000, () => {
      top = Math.max(top, Math.hypot(...w.anomaly('an')!.vel));
      return w.events.some((e) => /brought/.test(e.text));
    });
    const an = w.anomaly('an')!, anchor = w.unit('anc-1')!;
    expect(d(an.pos, [600, 0, 0])).toBeLessThan(TOW.arrive);
    expect(top).toBeLessThan(TOW.speed * 1.15);
    // Place stops it within a few units and holds it.
    until(w, 400, () => false);
    expect(d(an.pos, [600, 0, 0])).toBeLessThan(10);
    expect(Math.hypot(...an.vel)).toBeLessThan(0.1);
    expect(w.events.find((e) => /brought/.test(e.text))!.text).toBe(`Anchor: brought ${an.designation} there; holding its place.`);
    expect(anchor.order).toMatchObject({ type: 'stabilize', phase: 'holding', place: true, time: false });
    expect((anchor.order as { tow?: unknown }).tow).toBeUndefined();
    expect(anchor.charge).toBeGreaterThan(0.2);
  });

  it('shows as a tow while under way, with its target', () => {
    const w = world([{ id: 'an', ...tess, pos: [0, 0, 0] }], [-80, 0, 0]);
    w.submit({ type: 'tow', unitId: 'anc-1', anomalyId: 'an', target: [600, 0, 0] });
    w.step();
    expect(buildSnapshot(w, 1).units[0].order).toMatchObject({ type: 'tow', anomalyId: 'an', target: [600, 0, 0], holds: { time: false, place: true } });
  });

  it('a heavy sighting costs far more charge for the same way', () => {
    const used = (obj: typeof tess | typeof ring) => {
      const w = world([{ id: 'an', ...obj, pos: [0, 0, 0] }], [-(obj.radius + 50), 0, 0]);
      w.submit({ type: 'tow', unitId: 'anc-1', anomalyId: 'an', target: [100, 0, 0] });
      until(w, 3000, () => !w.unit('anc-1')!.order || w.events.some((e) => /brought/.test(e.text)));
      return 1 - w.unit('anc-1')!.charge!;
    };
    expect(used(ring)).toBeGreaterThan(2 * used(tess));
  });

  it('switching its holds ends the tow, and it holds the sighting where it is', () => {
    const w = world([{ id: 'an', ...tess, pos: [0, 0, 0] }], [-80, 0, 0]);
    w.submit({ type: 'tow', unitId: 'anc-1', anomalyId: 'an', target: [600, 0, 0] });
    until(w, 600, () => false);
    expect(w.submit({ type: 'setAnchor', unitId: 'anc-1', time: false, place: true })).toEqual({ ok: true });
    w.step();
    expect((w.unit('anc-1')!.order as { tow?: unknown }).tow).toBeUndefined();
    expect(buildSnapshot(w, 1).units[0].order!.type).toBe('stabilize');
  });

  it('refuses what it can’t do, saying why', () => {
    const w = new World(scenarioSector({ name: 'tow', laws, edge: 1e6, anomalies: [{ id: 'an', ...tess, pos: [0, 0, 0] }], units: [{ id: 'anc-1', kind: 'anchor', pos: [-80, 0, 0] }, { id: 'gm-1', kind: 'gravimeter', pos: [-60, 0, 30] }] }));
    w.step();
    expect(w.submit({ type: 'tow', unitId: 'gm-1', anomalyId: 'an', target: [1, 2, 3] })).toMatchObject({ ok: false, error: expect.stringMatching(/needs an anchor/) });
    expect(w.submit({ type: 'tow', unitId: 'anc-1', anomalyId: 'an', target: [1, Number.NaN, 3] as Vec3 })).toEqual({ ok: false, error: 'target must be three finite numbers' });
    w.unit('anc-1')!.charge = 0.05;
    expect(w.submit({ type: 'tow', unitId: 'anc-1', anomalyId: 'an', target: [1, 2, 3] })).toMatchObject({ ok: false, error: expect.stringMatching(/needs more charge to tow/) });
  });
});

describe('the Anchor’s tow into orbit', () => {
  const system = () => world([{ id: 'core', ...ring, pos: [0, 0, 0] }, { id: 'c', ...tess, pos: [900, 0, 100] }], [980, 0, 100]);

  it('needs the core weighed above zero, and room enough at that weight, warning nearer than is safe; it reads only the weighing', () => {
    const w = system();
    const core = w.anomaly('core')!;
    const tow = (target: Vec3) => w.submit({ type: 'tow', unitId: 'anc-1', anomalyId: 'c', target, orbit: 'core' });
    expect(tow([600, 0, 0])).toEqual({ ok: false, error: `weigh ${core.designation} first: an orbit's speed comes from its weight` });
    weighed(w, 'core', -13000);
    expect(tow([600, 0, 0])).toEqual({ ok: false, error: `${core.designation} weighs below zero: nothing orbits a push` });
    weighed(w, 'core', Math.round(core.mass));
    expect(tow([300, 0, 0])).toEqual({ ok: false, error: expect.stringMatching(new RegExp(`^too close to ${core.designation}: at the weight you measured it pulls harder there than the Anchor can; aim at least 35\\d from it$`)) });
    // Between that and where it pulls 45% of what the Anchor can, it goes ahead, warned (step 11e).
    expect(tow([400, 0, 0])).toMatchObject({ ok: true, note: expect.stringMatching(new RegExp(`That orbit is close to ${core.designation}: at the weight you measured it pulls there more than 45% of what the Anchor can, so its charge may run out before the orbit settles\\. At least 528 from it is safe\\.`)) });
    expect(w.submit({ type: 'tow', unitId: 'anc-1', anomalyId: 'c', target: [600, 0, 0], orbit: 'c' })).toEqual({ ok: false, error: `${w.anomaly('c')!.designation} can't orbit itself` });
    // Weighed a quarter as heavy, the limit comes in by half: the Anchor goes by the weighing, never the truth.
    weighed(w, 'core', Math.round(core.mass / 4));
    expect(tow([400, 0, 0])).toMatchObject({ ok: true });
    expect(w.submit({ type: 'tow', unitId: 'anc-1', anomalyId: 'c', target: [400, 0, 0], orbit: 'core' })).not.toMatchObject({ note: expect.stringMatching(/close to/) });
  });

  it('brings a companion onto a round orbit, lets go far off, moves clear, and the core holds it', () => {
    const w = system();
    const core = w.anomaly('core')!, c = w.anomaly('c')!;
    weighed(w, 'core', Math.round(core.mass));
    expect(w.submit({ type: 'tow', unitId: 'anc-1', anomalyId: 'c', target: [600, 0, 0], orbit: 'core' })).toMatchObject({ ok: true });
    w.step();
    expect(buildSnapshot(w, 1).units[0].order).toMatchObject({ type: 'tow', orbitOf: 'core' });
    until(w, 6000, () => w.unit('anc-1')!.order?.type === 'move');
    expect(w.events.some((e) => e.text === `Anchor: ${c.designation} is in orbit round ${core.designation}; let go, and moving clear of its path.`)).toBe(true);
    // Half an orbit on, it is still circling about 600 out, a companion of the core.
    let near = Infinity, far = 0;
    until(w, 4000, () => {
      const r = d(c.pos, core.pos);
      near = Math.min(near, r);
      far = Math.max(far, r);
      return false;
    });
    expect(near).toBeGreaterThan(600 * 0.8);
    expect(far).toBeLessThan(600 * 1.15);
    const bodies = w.anomalies.map((a) => ({ id: a.def.id, kind: 'anomaly', pos: a.pos, vel: a.vel, mass: a.mass, radius: a.def.radius }));
    expect(companionsOf(bodies, 1).get('core')).toEqual(['c']);
  });
});
