// Tides: a close pass heats both bodies, paid for by their motion past each other: fly-bys, and
// bodies falling to and fro through each other. A heated body's own motion runs faster, and the heat
// weighs ΔE/c²; what it is, and how it reads, stay the same.

import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import type { Scenario } from '../src/shared/lab';
import type { Vec3 } from '../src/shared/protocol';
import type { AnomalyDef } from '../src/sim/anomalies/spec';
import { labTruth } from '../src/sim/labTruth';
import { add3, dist3, len3, scale3, sub3 } from '../src/sim/math/vec';
import { closePass, heatedMass, internalEnergy, potentialAt, tidalHeat, tidalPass, type Body, type Laws, type TidalBody } from '../src/sim/physics';
import { scenarioFromWorld, scenarioSector } from '../src/sim/scenario';
import { World } from '../src/sim/world';

const file = (name: string) => JSON.parse(fs.readFileSync(path.resolve(__dirname, `../lab/scenarios/${name}.json`), 'utf8')) as Scenario;
const GAME: Laws = { G: 1, massScale: 0.15, c: Infinity };
const tb = (id: string, pos: Vec3, vel: Vec3, mass: number, radius: number, energy: number, pace = 1): TidalBody => ({ id, pos, vel, mass, radius, size: radius, energy, pace });

/** Everything the book counts for a pair: their motion, their pull on each other and from the rest, and their own motion's energy. */
function book(a: TidalBody, b: TidalBody, others: Body[]): number {
  const k = 0.5 * a.mass * len3(a.vel) ** 2 + 0.5 * b.mass * len3(b.vel) ** 2;
  const u = -a.mass * potentialAt(a.pos, [b], GAME, { radius: a.radius }) - a.mass * potentialAt(a.pos, others, GAME, { radius: a.radius }) - b.mass * potentialAt(b.pos, others, GAME, { radius: b.radius });
  return k + u + internalEnergy(a) + internalEnergy(b);
}
const after = (x: TidalBody, o: { mass: number; pace: number; vel: Vec3 }): TidalBody => ({ ...x, mass: o.mass, pace: o.pace, vel: o.vel });

describe('the heat of a fly-by', () => {
  it('falls as the fourth power of the softened distance, and a slow pass past a fast-moving body heats it less', () => {
    const still = { mass: 50, size: 20, energy: 0, pace: 1 };
    expect(tidalHeat(still, { mass: 13000 }, 100, 20, 0, 1) / tidalHeat(still, { mass: 13000 }, 50, 20, 0, 1)).toBeCloseTo(1 / 16, 12);
    const brisk = { mass: 13000, size: 34, energy: 6, pace: 1 };
    expect(tidalHeat(brisk, { mass: 50 }, 20, 2, 34, 1)).toBeLessThan(tidalHeat(brisk, { mass: 50 }, 20, 40, 34, 1));
    expect(tidalHeat(still, { mass: 13000 }, 20, 20, 34, 0)).toBe(0);
  });
});

describe('the book of a fly-by', () => {
  const heavy = () => tb('h', [0, 0, 0], [0, 0, 0], 13000, 34, 6.3);
  const light = (vel: Vec3) => tb('l', [0, 15, 0], vel, 50, 20, 0.03);
  const others: Body[] = [
    { id: 'far', pos: [500, 0, 0], vel: [0, 0, 0], mass: 5000, radius: 30 },
    { id: 'ship', pos: [0, 120, 0], vel: [0, 0, 0], mass: 6, radius: 7 },
  ];

  it('balances: motion, every pull and both bodies’ own energy add up to what they were, and momentum is kept', () => {
    const a = light([40, 0, 0]), b = heavy();
    const out = tidalPass(a, b, others, GAME, 15)!;
    expect(out).not.toBeNull();
    const a2 = after(a, out.a), b2 = after(b, out.b);
    expect(Math.abs(book(a2, b2, others) - book(a, b, others)) / Math.abs(book(a, b, others))).toBeLessThan(1e-9);
    const p = (x: TidalBody, y: TidalBody) => add3(scale3(x.vel, x.mass), scale3(y.vel, y.mass));
    expect(len3(sub3(p(a2, b2), p(a, b))) / len3(p(a, b))).toBeLessThan(1e-12);
  });

  it('a body takes its heat into its own motion: its pace rises by the square root of its energy’s rise, and the heat weighs ΔE/c²', () => {
    const a = light([40, 0, 0]), b = heavy();
    const out = tidalPass(a, b, others, GAME, 15)!;
    const rise = 1 + out.a.heat / internalEnergy(a);
    expect(out.a.pace).toBeCloseTo(Math.sqrt(rise), 12);
    expect(out.a.heat).toBeCloseTo(tidalHeat(a, b, 15, 40, 34, 1), 9);
    // With no light speed heat weighs nothing; at the game's, ΔE/c².
    expect(out.a.mass).toBe(a.mass);
    const lit = tidalPass(a, b, others, { ...GAME, c: 100 }, 15)!;
    expect(lit.a.mass - a.mass).toBeCloseTo(lit.a.heat / 1e4, 12);
    expect(heatedMass(a.mass, a.size, a.energy, lit.a.pace, 100)).toBeCloseTo(lit.a.mass, 9);
    // The light one takes far more of it, for its own energy, than the heavy one, whose own fast motion answers smoothly.
    expect(out.a.heat / internalEnergy(a)).toBeGreaterThan(100 * (out.b.heat / internalEnergy(b)));
  });

  it('a fall is heated too, but not a swing wholly inside the larger body, where its tide is the same everywhere', () => {
    expect(tidalPass(light([1, 0, 0]), heavy(), others, GAME, 15)).not.toBeNull();
    const deep = tb('l', [0, 3, 0], [1, 0, 0], 50, 5, 0.03);
    expect(tidalPass(deep, heavy(), others, GAME, 3)).toBeNull();
    expect(tidalPass(light([40, 0, 0]), heavy(), others, { ...GAME, G: 0 }, 15)).toBeNull();
  });
});

describe('tides in the world', () => {
  /** The tidal-pass scenario, with a ship where it is wanted, run past its pass. */
  function pass(ship?: Vec3) {
    const s = file('tidal-pass');
    const w = new World(scenarioSector(ship ? { ...s, units: [{ id: 'wf-1', kind: 'witness_frame', pos: ship }] } : s));
    w.step();
    const an = w.anomaly('an-l')!;
    an.evidence = { ...an.evidence, mass: { value: an.mass, sigma: 1, orbits: 1, confidence: 0.9, observationId: 'obs-m', grade: 'good', reasons: [] } };
    const truth = labTruth(w, 'an-l')!;
    const start = { mass: an.mass, pace: an.pace };
    for (let t = 0; t < 300; t++) w.step();
    return { w, an, truth, start };
  }

  it('a light body skimming a heavy flow comes out faster in its own motion, a hair heavier, and reads the same', () => {
    const { w, an, truth, start } = pass();
    expect(start.pace).toBe(1);
    expect(an.pace).toBeGreaterThan(1.4);
    expect(an.mass).toBeCloseTo(heatedMass(an.restMass, an.def.size ?? an.def.radius, an.meanEnergy, an.pace, 100), 9);
    expect(an.mass / start.mass).toBeLessThan(1.01);
    expect(w.log.some((l) => l.type === 'tide')).toBe(true);
    const now = labTruth(w, 'an-l')!;
    expect(now.evidence.dimension?.value).toBe(truth.evidence.dimension?.value);
    expect(now.evidence.dynamics?.regime).toBe(truth.evidence.dynamics?.regime);
    expect(now.evidence.dynamics?.rigid).toBe(truth.evidence.dynamics?.rigid);
    expect(now.discovery?.kind).toBe(truth.discovery?.kind);
    expect(now.discovery?.reveal?.label).toMatch(/its motion sped up ×\d\.\d+ since it appeared \(tides\)/);
  });

  it('seen by a ship, the speed-up is said, and its weight moved too little to mark the weighing; unseen, nothing is said', () => {
    const seen = pass([0, 200, 0]);
    const said = seen.w.events.filter((e) => e.type === 'anomaly_changed' && e.refs.anomalyId === 'an-l');
    expect(said.some((e) => /its motion sped up ×1\.\d\d in a close pass with /.test(e.text))).toBe(true);
    expect(said.some((e) => /weighs more|marked/.test(e.text))).toBe(false);
    expect(seen.an.evidence.mass?.changedSince).toBeUndefined();
    const unseen = pass([0, 1400, 0]);
    expect(unseen.w.events.some((e) => e.type === 'anomaly_changed')).toBe(false);
    expect(unseen.w.log.some((l) => l.type === 'changed')).toBe(true);
  });

  it('with light slower, the same pass moves its weight past 1%, and a ship that sees it marks the weighing from before', () => {
    const s = file('tidal-pass');
    const w = new World(scenarioSector({ ...s, laws: { ...s.laws, c: 35 }, units: [{ id: 'wf-1', kind: 'witness_frame', pos: [0, 200, 0] }] }));
    w.step();
    const an = w.anomaly('an-l')!;
    an.evidence = { ...an.evidence, mass: { value: an.mass, sigma: 1, orbits: 1, confidence: 0.9, observationId: 'obs-m', grade: 'good', reasons: [] } };
    for (let t = 0; t < 300; t++) w.step();
    expect(an.mass / an.restMass).toBeGreaterThan(1.01);
    expect(an.evidence.mass?.changedSince).toBeGreaterThan(0);
    expect(w.events.some((e) => e.type === 'anomaly_changed' && /and it weighs more\. Its weighing from before is marked/.test(e.text))).toBe(true);
  });

  it('a body falling to and fro through a heavy one is caught by its tides: heated pass by pass, it ends swinging inside, and nothing runs away', () => {
    const w = new World(scenarioSector(file('deep-fall')));
    const l = w.anomaly('an-l')!, h = w.anomaly('an-h')!;
    for (let t = 0; t < 18000; t++) w.step();
    expect(l.pace).toBeGreaterThan(5);
    expect(l.mass / l.restMass).toBeLessThan(1.1);
    expect(dist3(l.pos, h.pos)).toBeLessThan(h.def.radius);
    expect(len3(sub3(l.vel, h.vel)), 'still swinging').toBeGreaterThan(1);
    // Tides off (a lab switch): the same fall climbs back to where it began every time.
    const off = new World(scenarioSector({ ...file('deep-fall'), tides: false }));
    for (let t = 0; t < 3000; t++) off.step();
    expect(off.anomaly('an-l')!.pace).toBe(1);
    expect(off.log.some((x) => x.type === 'tide')).toBe(false);
  });

  it('Save as picks a heated body up exactly', () => {
    const { w } = pass();
    const b = new World(scenarioSector(JSON.parse(JSON.stringify(scenarioFromWorld(w))) as Scenario));
    b.labFindAll();
    const state = (x: World) => x.anomalies.map((a) => ({ id: a.def.id, pos: a.pos, vel: a.vel, mass: a.mass, pace: a.pace, model: a.model.state() }));
    expect(state(b)).toEqual(state(w));
    for (let t = 0; t < 200; t++) {
      w.step();
      b.step();
    }
    expect(state(b)).toEqual(state(w));
  });
});

describe('when a pass counts, and how much it heats (build order step 10a, Part 2b)', () => {
  const M = 13000;
  const core = (): Body => ({ id: 'c', pos: [0, 0, 0], vel: [0, 0, 0], mass: M, radius: 34 });
  const light = (pos: Vec3, vel: Vec3): Body => ({ id: 'l', pos, vel, mass: 50, radius: 20 });
  const mu = GAME.G * (M + 50);
  /** A point on an orbit of nearest point `near` and eccentricity `e`, `theta` from its nearest point (negative: still closing). */
  const onOrbit = (near: number, e: number, theta: number): Body => {
    const p = near * (1 + e), r = p / (1 + e * Math.cos(theta)), s = Math.sqrt(mu / p);
    const vr = s * e * Math.sin(theta), vt = s * (1 + e * Math.cos(theta));
    const c = Math.cos(theta), n = Math.sin(theta);
    return light([r * c, r * n, 0], [vr * c - vt * n, vr * n + vt * c, 0]);
  };

  it('a fly-by from far off gives all of a shock, at its closest', () => {
    const p = closePass(core(), light([-2, 60, 0], [40, 0, 0]), GAME, 0.1);
    expect(p?.change).toBe(1);
    expect(p?.minDist).toBeCloseTo(60, 6);
    // Not yet at its closest within the tick: no pass.
    expect(closePass(core(), light([-20, 60, 0], [40, 0, 0]), GAME, 0.1)).toBeNull();
  });

  it('a round orbit gives none, even barely closing', () => {
    const v = Math.sqrt(mu / 150);
    expect(closePass(core(), light([150, 0, 0], [-0.001, v, 0]), GAME, 0.1)).toBeNull();
    expect(closePass(core(), light([150, 0, 0], [-0.05, v, 0]), GAME, 0.1)).toBeNull();
  });

  it('an eccentric orbit counts once an orbit, at its nearest point, with the share its tide changes by', () => {
    const at = closePass(core(), onOrbit(150, 0.4, -0.005), GAME, 0.1);
    expect(at?.minDist).toBeCloseTo(150, 3);
    expect(at?.change).toBeCloseTo((1 - (0.6 / 1.4) ** 3) ** 2, 6);
    // Closing, but far from its nearest point: no pass (the straight-line test took many such ticks).
    for (const theta of [-0.3, -1, -2.5]) expect(closePass(core(), onOrbit(150, 0.4, theta), GAME, 0.1), `θ ${theta}`).toBeNull();
  });

  /** A heavy tesseract and a 5-cell 300 out, moving about their centre of weight: round, or from its farthest point with eccentricity `e`. */
  function system(e: number) {
    const shape = (id: string, pos: Vec3, extra: Pick<AnomalyDef, 'params' | 'radius' | 'size'>): AnomalyDef => ({ id, generator: 'mirrorShape', pos, ...extra });
    const w = new World({
      id: 'sys', name: 'sys', seed: 'sys', radius: 200, edge: 1e9, units: [], landmarks: [], laws: GAME, lab: true, revealAll: true,
      anomalies: [
        shape('core', [0, 0, 0], { params: { mirrors: 4, m1: 4, m2: 3, m3: 3, off: 1, omega1: 0.27, omega2: 0.19 }, radius: 60, size: 120 }),
        shape('l', [300, 0, 0], { params: { mirrors: 4, m1: 3, m2: 3, m3: 3, off: 1, omega1: 0.35, omega2: 0.21 }, radius: 20 }),
      ],
    });
    const c = w.anomaly('core')!, l = w.anomaly('l')!;
    const k = GAME.G * (c.mass + l.mass);
    const v = Math.sqrt((k / 300) * (1 - e));
    c.vel = [0, (-v * l.mass) / (c.mass + l.mass), 0];
    l.vel = [0, (v * c.mass) / (c.mass + l.mass), 0];
    const a = 300 / (1 + e);
    return { w, period: 2 * Math.PI * Math.sqrt((a * a * a) / k), near: a * (1 - e) };
  }
  const tides = (w: World) => w.log.filter((x) => x.type === 'tide');

  it('in a world, a round orbit takes no heat and keeps its shape', () => {
    const { w } = system(0);
    let least = Infinity, most = 0;
    for (let t = 0; t < 6000; t++) {
      w.step();
      const d = dist3(w.anomaly('l')!.pos, w.anomaly('core')!.pos);
      least = Math.min(least, d);
      most = Math.max(most, d);
    }
    expect(tides(w)).toHaveLength(0);
    expect(least).toBeGreaterThan(297);
    expect(most).toBeLessThan(303);
    expect(w.anomaly('l')!.pace).toBe(1);
  });

  it('in a world, an eccentric orbit is heated once at each nearest point', () => {
    const { w, period, near } = system(0.4);
    expect(near).toBeGreaterThan(60 + 20);
    for (let t = 0; t < Math.round(3 * period * 10); t++) w.step();
    const passes = tides(w);
    expect(passes.length).toBeGreaterThanOrEqual(2);
    expect(passes.length).toBeLessThanOrEqual(4);
    for (let i = 1; i < passes.length; i++) expect((passes[i].tick - passes[i - 1].tick) / 10).toBeGreaterThan(0.8 * period);
    for (const p of passes) expect((p.data as { minDist: number }).minDist / near).toBeCloseTo(1, 1);
    expect(w.anomaly('l')!.pace).toBeGreaterThan(1);
  });
});
