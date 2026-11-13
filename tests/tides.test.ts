// Tides: a close fly-by heats both bodies, paid for by their motion past each other. A heated body's
// own motion runs faster and it weighs more; what it is, and how it reads, stay the same.

import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import type { Scenario } from '../src/shared/lab';
import type { Vec3 } from '../src/shared/protocol';
import { labTruth } from '../src/sim/labTruth';
import { add3, len3, scale3, sub3 } from '../src/sim/math/vec';
import { internalEnergy, potentialAt, tidalHeat, tidalPass, type Body, type Laws, type TidalBody } from '../src/sim/physics';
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

  it('a body takes its heat into its own motion: its weight rises by the square root of its energy’s rise, its pace by the fourth root', () => {
    const a = light([40, 0, 0]), b = heavy();
    const out = tidalPass(a, b, others, GAME, 15)!;
    const rise = 1 + out.a.heat / internalEnergy(a);
    expect(out.a.mass / a.mass).toBeCloseTo(Math.sqrt(rise), 12);
    expect(out.a.pace).toBeCloseTo(rise ** 0.25, 12);
    expect(out.a.heat).toBeCloseTo(tidalHeat(a, b, 15, 40, 34, 1), 9);
    // The light one takes far more of it, for its weight, than the heavy one, whose own fast motion answers smoothly.
    expect(out.a.mass / a.mass - 1).toBeGreaterThan(100 * (out.b.mass / b.mass - 1));
  });

  it('only a fly-by is heated: a pair that stays together is left alone', () => {
    expect(tidalPass(light([1, 0, 0]), heavy(), others, GAME, 15)).toBeNull();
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

  it('a light body skimming a heavy flow comes out heavier and faster in its own motion, and reads the same', () => {
    const { w, an, truth, start } = pass();
    expect(start.pace).toBe(1);
    expect(an.pace).toBeGreaterThan(1.05);
    expect(an.mass / start.mass).toBeCloseTo(an.pace ** 2, 9);
    expect(w.log.some((l) => l.type === 'tide')).toBe(true);
    const now = labTruth(w, 'an-l')!;
    expect(now.evidence.dimension?.value).toBe(truth.evidence.dimension?.value);
    expect(now.evidence.dynamics?.regime).toBe(truth.evidence.dynamics?.regime);
    expect(now.evidence.dynamics?.rigid).toBe(truth.evidence.dynamics?.rigid);
    expect(now.discovery?.kind).toBe(truth.discovery?.kind);
    expect(now.discovery?.reveal?.label).toMatch(/its motion sped up ×\d\.\d+ since it appeared \(tides\)/);
  });

  it('seen by a ship, the change is said and the weighing marked; unseen, nothing is said', () => {
    const seen = pass([0, 200, 0]);
    expect(seen.w.events.some((e) => e.type === 'anomaly_changed' && e.refs.anomalyId === 'an-l' && /sped up in a close pass with .+, and it weighs more/.test(e.text))).toBe(true);
    expect(seen.an.evidence.mass?.changedSince).toBeGreaterThan(0);
    const unseen = pass([0, 1400, 0]);
    expect(unseen.w.events.some((e) => e.type === 'anomaly_changed')).toBe(false);
    expect(unseen.an.evidence.mass?.changedSince).toBeUndefined();
    expect(unseen.w.log.some((l) => l.type === 'changed')).toBe(true);
  });

  it('a body bobbing through a heavy one, or an orbit, is never heated', () => {
    for (const name of ['falls-from-above', 'two-body-orbit']) {
      const w = new World(scenarioSector(file(name)));
      for (let t = 0; t < 1800; t++) w.step();
      expect(w.anomalies.every((a) => a.pace === 1), name).toBe(true);
      expect(w.log.some((l) => l.type === 'tide'), name).toBe(false);
    }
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
