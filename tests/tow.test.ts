// The Anchor's tow (build order step 10b): its Place with a destination. The gravity tractor pulls a
// sighting toward a target at up to 6 u/s, brakes in time and holds it there; into orbit, it brings it
// onto a round orbit about a sighting the player has weighed (the orbit's speed comes from that
// weighing), circles out and lets go. A heavy sighting costs far more charge. Nothing reads a hidden
// weight.

import { describe, expect, it } from 'vitest';
import type { Scenario } from '../src/shared/lab';
import type { Vec3 } from '../src/shared/protocol';
import { companionsOf } from '../src/sim/orbits';
import { pathAhead, type PathView } from '../src/sim/pathAhead';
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

describe('the tow’s estimate counts its target’s own motion (step 11’s playtest)', () => {
  it('a flow already moving off the way costs more, and the warning says why', () => {
    const est = (vel: Vec3) => {
      const w = world([{ id: 'an', ...ring, pos: [0, 0, 0], vel }], [-90, 0, 0]);
      weighed(w, 'an', Math.round(w.anomaly('an')!.mass));
      return w.submit({ type: 'tow', unitId: 'anc-1', anomalyId: 'an', target: [300, 0, 0] });
    };
    const still = est([0, 0, 0]), moving = est([-11, 0, 0]);
    const pctOf = (r: { ok: boolean; note?: string }) => Number((r.ok && r.note?.match(/roughly (\d+)% of a full charge/)?.[1]) ?? 0);
    expect(pctOf(moving)).toBeGreaterThan(2 * pctOf(still));
    expect(moving).toMatchObject({ ok: true, note: expect.stringMatching(/Anomaly α's own motion of about 11 u\/s off the way taken off first/) });
  });
});

describe('the Anchor’s tow of a structure in place (step 11’s playtest)', () => {
  /** A Research Station in place, drifting off at 3 u/s; an Anchor near it; a ship; a station still docked; a buoy on its way to its place. */
  function drifting(): World {
    const w = new World(
      scenarioSector({
        name: 'tow-structure',
        laws,
        edge: 1e6,
        anomalies: [],
        units: [
          { id: 'ms-1', kind: 'mothership', pos: [0, 0, -2000] },
          { id: 'rs-1', kind: 'research_station', pos: [300, 0, 0], vel: [3, 0, 0], placed: true },
          { id: 'anc-1', kind: 'anchor', pos: [260, 0, 40] },
          { id: 'gm-1', kind: 'gravimeter', pos: [200, 0, -40] },
          { id: 'buoy-1', kind: 'listening_buoy', pos: [100, 0, 100] },
        ],
      }),
    );
    w.step();
    return w;
  }
  const pathView = (w: World): PathView => {
    const s = buildSnapshot(w, 1);
    return { units: s.units, anomalies: s.anomalies, rimSoundings: [], G: w.laws.G, c: w.laws.c, radius: w.sector.radius };
  };

  it('brings a drifting station back to the point and holds it, by its stated weight, needing no weighing', () => {
    const w = drifting();
    const r = w.submit({ type: 'tow', unitId: 'anc-1', structureId: 'rs-1', target: [0, 0, 0] });
    expect(r).toEqual({ ok: true });
    w.step();
    const snap = buildSnapshot(w, 1).units.find((u) => u.id === 'anc-1')!;
    expect(snap.order).toMatchObject({ type: 'tow', targetId: 'rs-1', target: [0, 0, 0], holds: { time: false, place: true } });
    expect(snap.order!.anomalyId).toBeUndefined();
    expect(w.events.at(-1)!.text).toBe('Anchor: tow Research Station there.');
    let top = 0;
    until(w, 6000, () => {
      top = Math.max(top, Math.hypot(...w.unit('rs-1')!.vel));
      return w.events.some((e) => /brought/.test(e.text));
    });
    const rs = w.unit('rs-1')!, anchor = w.unit('anc-1')!;
    expect(w.events.find((e) => /brought/.test(e.text))).toMatchObject({ text: 'Anchor: brought Research Station there; holding its place.', refs: { unitIds: ['anc-1', 'rs-1'] } });
    expect(d(rs.pos, [0, 0, 0])).toBeLessThan(TOW.arrive);
    expect(top).toBeLessThan(TOW.speed * 1.15);
    until(w, 400, () => false);
    expect(d(rs.pos, [0, 0, 0])).toBeLessThan(10);
    expect(Math.hypot(...rs.vel)).toBeLessThan(0.1);
    expect(anchor.order).toMatchObject({ type: 'stabilize', structure: true, anomalyId: 'rs-1', phase: 'holding', place: true, time: false });
    expect(anchor.charge).toBeGreaterThan(0.2);
    // Its path ahead says the Anchor holds it, and the Anchor's card names it.
    expect(pathAhead('rs-1', pathView(w))).toMatchObject({ kind: 'held', notes: ['Held in place by Anchor.'] });
    expect(buildSnapshot(w, 1).units.find((u) => u.id === 'anc-1')!.order).toMatchObject({ type: 'stabilize', targetId: 'rs-1' });
    // A structure has no clock to hold.
    expect(w.submit({ type: 'setAnchor', unitId: 'anc-1', time: true, place: true })).toEqual({ ok: false, error: 'Research Station has no clock to hold: a structure only drifts' });
  });

  it('while towed, its path ahead runs straight to the point, as the Anchor takes it', () => {
    const w = drifting();
    w.submit({ type: 'tow', unitId: 'anc-1', structureId: 'rs-1', target: [0, 0, 0] });
    until(w, 3000, () => (w.unit('anc-1')!.order as { phase?: string } | null)?.phase === 'holding');
    expect(pathAhead('rs-1', pathView(w))).toMatchObject({ kind: 'held', notes: ['Towed by Anchor to its point: it goes where the Anchor takes it.'] });
  });

  it('puts a buoy in orbit round a sighting you have weighed', () => {
    const w = new World(scenarioSector({ name: 'tow-buoy', laws, edge: 1e6, anomalies: [{ id: 'core', ...ring, pos: [0, 0, 0] }], units: [{ id: 'buoy-1', kind: 'listening_buoy', pos: [900, 0, 100], placed: true }, { id: 'anc-1', kind: 'anchor', pos: [940, 0, 120] }] }));
    w.step();
    weighed(w, 'core', Math.round(w.anomaly('core')!.mass));
    expect(w.submit({ type: 'tow', unitId: 'anc-1', structureId: 'buoy-1', target: [600, 0, 0], orbit: 'core' })).toMatchObject({ ok: true });
    until(w, 8000, () => w.unit('anc-1')!.order?.type === 'move');
    expect(w.events.some((e) => e.text === `Anchor: Listening Buoy is in orbit round ${w.anomaly('core')!.designation}; let go, and moving clear of its path.`)).toBe(true);
    let near = Infinity, far = 0;
    until(w, 3000, () => {
      const r = d(w.unit('buoy-1')!.pos, w.anomaly('core')!.pos);
      near = Math.min(near, r);
      far = Math.max(far, r);
      return false;
    });
    expect(near).toBeGreaterThan(600 * 0.8);
    expect(far).toBeLessThan(600 * 1.15);
  });

  it('refuses a ship, a structure docked or not yet in place, and naming both or neither', () => {
    const w = drifting();
    expect(w.submit({ type: 'tow', unitId: 'anc-1', structureId: 'gm-1', target: [0, 0, 0] })).toEqual({ ok: false, error: 'Gravimeter flies itself: the Anchor tows sightings and structures in place' });
    expect(w.submit({ type: 'tow', unitId: 'anc-1', structureId: 'buoy-1', target: [0, 0, 0] })).toEqual({ ok: false, error: "Listening Buoy isn't in place yet: it is still flying to its place under its own orders" });
    w.unit('buoy-1')!.dockedIn = 'ms-1';
    expect(w.submit({ type: 'tow', unitId: 'anc-1', structureId: 'buoy-1', target: [0, 0, 0] })).toEqual({ ok: false, error: 'Listening Buoy is docked: it can\'t be towed until it is in place' });
    expect(w.submit({ type: 'tow', unitId: 'anc-1', structureId: 'nope', target: [0, 0, 0] })).toEqual({ ok: false, error: 'unknown unit nope' });
    expect(w.submit({ type: 'tow', unitId: 'anc-1', target: [0, 0, 0] })).toEqual({ ok: false, error: 'tow needs anomalyId or structureId (one of them)' });
    expect(w.submit({ type: 'tow', unitId: 'anc-1', anomalyId: 'an', structureId: 'rs-1', target: [0, 0, 0] })).toEqual({ ok: false, error: 'tow needs anomalyId or structureId (one of them)' });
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
