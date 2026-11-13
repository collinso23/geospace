// Relativistic motion (build order step 8): a push changes momentum, never speed directly, so
// nothing with weight reaches light speed. At low speed it is Newton; momentum stays exact and the
// energy (motion's (γ − 1)·m·c² plus every pull) stays bounded.

import { describe, expect, it } from 'vitest';
import { LAWS_01 } from '../src/content/sector01';
import type { AnomalyDef } from '../src/sim/anomalies/spec';
import { add3, dist3, len3, scale3, sub3 } from '../src/sim/math/vec';
import {
  circularSpeed, clockRate, internalEnergy, kickVelocity, kineticEnergy, lorentzFactor, potentialAt, properVelocity, stepFree, tidalPass,
  type Body, type Laws, type TidalBody,
} from '../src/sim/physics';
import { steer, type Unit } from '../src/sim/units';
import { buildSnapshot } from '../src/sim/visibility';
import { World, type SectorDef } from '../src/sim/world';
import type { Vec3 } from '../src/shared/protocol';

const body = (id: string, pos: Vec3, vel: Vec3, mass: number, radius = 1): Body => ({ id, pos, vel, mass, radius });
const laws = (c: number): Laws => ({ G: 1, massScale: 1, c });
const momentum = (bs: Body[], c: number): Vec3 => [0, 1, 2].map((k) => bs.reduce((s, b) => s + b.mass * properVelocity(b.vel, c)[k], 0)) as Vec3;
function energy(bs: Body[], l: Laws): number {
  let e = 0;
  for (const b of bs) e += kineticEnergy(b.mass, b.vel, l.c);
  for (let i = 0; i < bs.length; i++) for (let j = i + 1; j < bs.length; j++) e -= (l.G * bs[i].mass * bs[j].mass) / dist3(bs[i].pos, bs[j].pos);
  return e;
}

describe('relativistic motion', () => {
  it('pushing forever never reaches light speed: it nears it smoothly, and momentum grows as pushed', () => {
    const c = 100;
    let v: Vec3 = [0, 0, 0];
    let last = 0;
    for (let i = 1; i <= 10000; i++) {
      v = kickVelocity(v, [1000, 0, 0], 0.1, c);
      const s = len3(v);
      expect(s).toBeLessThan(c);
      expect(s).toBeGreaterThanOrEqual(last - 1e-9);
      last = s;
      if (i === 1000) expect(properVelocity(v, c)[0] / (1000 * 0.1 * i)).toBeCloseTo(1, 6);
    }
    expect(last).toBeGreaterThan(0.999999 * c);
  });

  it('with no light speed a kick is Newton’s, exactly; at a far higher one, an orbit matches Newton’s to 1e-6', () => {
    expect(kickVelocity([1, 2, 3], [0.5, -1, 2], 0.1, Infinity)).toEqual(add3([1, 2, 3], scale3([0.5, -1, 2], 0.1)));
    const make = () => [body('a', [0, 0, 0], [0, 0, 0], 1000, 5), body('b', [100, 0, 0], [0, Math.sqrt(1000 / 100), 0], 1)];
    const newton = make(), fast = make();
    for (let i = 0; i < 1000; i++) {
      stepFree(newton, [], laws(Infinity), 0.1);
      stepFree(fast, [], laws(1e6), 0.1);
    }
    for (const k of [0, 1, 2]) expect(Math.abs(newton[1].pos[k] - fast[1].pos[k])).toBeLessThan(1e-6);
  });

  it('a fast two-body orbit (half light speed) keeps its momentum exactly and its energy bounded', () => {
    const c = 20, l = laws(c);
    const v = circularSpeed(5000 / 50, c);
    expect(v / c).toBeGreaterThan(0.4);
    const bs = [body('a', [0, 0, 0], [0, 0, 0], 5000, 5), body('b', [50, 0, 0], [0, v, 2], 1)];
    const p0 = momentum(bs, c), e0 = energy(bs, l);
    let worst = 0;
    for (let i = 0; i < 3000; i++) {
      stepFree(bs, [], l, 0.1);
      worst = Math.max(worst, Math.abs(energy(bs, l) - e0) / Math.abs(e0));
      expect(len3(bs[1].vel)).toBeLessThan(c);
    }
    expect(len3(sub3(momentum(bs, c), p0))).toBeLessThan(1e-9);
    expect(worst).toBeLessThan(2e-3);
  });

  it('a circle under light speed needs γ·v²·r = G·M, and flown at that speed it stays a circle', () => {
    expect(circularSpeed(100, Infinity)).toBe(10);
    const c = 20, v = circularSpeed(100, c);
    expect(lorentzFactor(v, c) * v * v).toBeCloseTo(100, 9);
    const bs = [body('a', [0, 0, 0], [0, 0, 0], 5000, 5), body('b', [50, 0, 0], [0, v, 0], 1e-6)];
    let far = 0, near = Infinity;
    for (let i = 0; i < 400; i++) {
      stepFree(bs, [], laws(c), 0.1);
      const r = dist3(bs[0].pos, bs[1].pos);
      far = Math.max(far, r);
      near = Math.min(near, r);
    }
    expect(far / near).toBeLessThan(1.01);
  });

  it('a Scout told to fly faster than light nears it but never reaches it', () => {
    const scout: Unit = { id: 'ps-1', kind: 'parallax_scout', name: 'Scout', pos: [0, 0, 0], vel: [0, 0, 0], forward: [1, 0, 0], order: null };
    // Its cruise speed (26) is above this light speed (20): its engines keep pushing, and the speed only nears it.
    for (let i = 0; i < 600; i++) steer(scout, [1e7, 0, 0], 0.1, [0, 0, 0], [0, 0, 0], [0, 0, 0], 20);
    expect(len3(scout.vel)).toBeLessThan(20);
    expect(len3(scout.vel)).toBeGreaterThan(19.5);
  });
});

describe('light speed in the game', () => {
  const ring = (id: string, pos: Vec3): AnomalyDef => ({ id, generator: 'ringFlow', params: { N: 5, F: 8.5 }, pos, radius: 34 });
  const sector = (anomalies: AnomalyDef[], units: SectorDef['units'] = [], l: Laws = LAWS_01): SectorDef => ({ id: 'rel', name: 'Relativity', seed: 'rel', radius: 1400, landmarks: [], laws: l, anomalies, units });

  it('is 100 units a second, and a clock at a ring flow’s station runs about 1.6% slow', () => {
    expect(LAWS_01.c).toBe(100);
    const w = new World(sector([ring('an-r', [0, 0, 0])]));
    const bodies = w.anomalies.map((a) => ({ id: a.def.id, pos: a.pos, vel: a.vel, mass: a.mass, radius: a.def.radius }));
    const at: Vec3 = [74, 0, 0];
    const rate = w.properRate(at, [0, 0, 0], bodies);
    expect(rate).toBe(clockRate(at, [0, 0, 0], bodies, LAWS_01));
    expect(rate).toBeCloseTo(Math.sqrt(1 - (2 * potentialAt(at, bodies, LAWS_01)) / 1e4), 12);
    expect(rate).toBeGreaterThan(0.97);
    expect(rate).toBeLessThan(0.995);
  });

  it('a ship at work beside a ring flow shows its slow clock, and the field guide says why', () => {
    const w = new World(sector([ring('an-r', [0, 0, 0])], [{ id: 'fp-1', kind: 'flow_probe', name: 'Flow Probe', pos: [74, 0, 0] }]));
    w.step();
    // Idle beside it, its clock runs slow, but nothing it does waits on it: no note yet.
    expect(buildSnapshot(w, 1).units[0].clock).toBeLessThan(0.99);
    expect(w.fieldNotes.some((n) => n.id === 'light-1')).toBe(false);
    expect(w.submit({ type: 'probe', unitId: 'fp-1', anomalyId: 'an-r' }).ok).toBe(true);
    const phase = () => { const o = w.unit('fp-1')!.order; return o && o.type === 'probe' ? o.phase : null; };
    for (let t = 0; t < 600 && phase() !== 'measuring'; t++) w.step();
    w.step();
    const view = buildSnapshot(w, 1).units.find((u) => u.id === 'fp-1')!;
    expect(view.clock).toBeGreaterThan(0.95);
    expect(view.clock).toBeLessThan(0.99);
    const note = w.fieldNotes.find((n) => n.id === 'light-1');
    expect(note?.text).toMatch(/Flow Probe's clock ran \d% slow beside Anomaly/);
    expect(note?.text).toMatch(/100 units a second here/);
    // Far from anything, at rest, its clock keeps time: nothing is shown.
    const calm = new World(sector([ring('an-r', [0, 0, 0])], [{ id: 'fp-1', kind: 'flow_probe', name: 'Flow Probe', pos: [1200, 0, 0] }]));
    calm.step();
    expect(buildSnapshot(calm, 1).units[0].clock).toBeUndefined();
  });

  it('the Gravimeter weighs a heavy flow within 1% by its orbit, its γ allowed for', () => {
    const w = new World(sector([ring('an-r', [0, 0, 0])], [{ id: 'gm-1', kind: 'gravimeter', name: 'Gravimeter', pos: [0, 0, 110] }], { ...LAWS_01, massScale: 0.5 }));
    w.step();
    expect(w.submit({ type: 'weigh', unitId: 'gm-1', anomalyId: 'an-r' }).ok).toBe(true);
    for (let i = 0; i < 6000 && !w.observations.length; i++) w.step();
    const m = w.anomaly('an-r')!.evidence.mass!;
    expect(m.orbits).toBe(1);
    expect(Math.abs(m.value - w.anomaly('an-r')!.mass) / w.anomaly('an-r')!.mass).toBeLessThan(0.01);
  });

  it('a tidal fly-by at two thirds of light speed balances its book and keeps its momentum exactly', () => {
    const l: Laws = { G: 1, massScale: 0.15, c: 60 };
    const tb = (id: string, pos: Vec3, vel: Vec3, mass: number, radius: number, e: number): TidalBody => ({ id, pos, vel, mass, radius, size: radius, energy: e, pace: 1, rest: mass });
    const a = tb('l', [0, 15, 0], [40, 0, 0], 50, 20, 0.03), b = tb('h', [0, 0, 0], [0, 0, 0], 13000, 34, 6.3);
    const others: Body[] = [body('far', [500, 0, 0], [0, 0, 0], 5000, 30)];
    const book = (x: TidalBody, y: TidalBody) =>
      kineticEnergy(x.mass, x.vel, l.c) + kineticEnergy(y.mass, y.vel, l.c) - x.mass * potentialAt(x.pos, [y], l, { radius: x.radius }) - x.mass * potentialAt(x.pos, others, l, { radius: x.radius }) - y.mass * potentialAt(y.pos, others, l, { radius: y.radius }) + internalEnergy(x) + internalEnergy(y);
    const out = tidalPass(a, b, others, l, 15)!;
    expect(out).not.toBeNull();
    const a2 = { ...a, ...out.a }, b2 = { ...b, ...out.b };
    expect(Math.abs(book(a2, b2) - book(a, b)) / Math.abs(book(a, b))).toBeLessThan(1e-9);
    const p = (x: TidalBody, y: TidalBody) => add3(scale3(properVelocity(x.vel, l.c), x.mass), scale3(properVelocity(y.vel, l.c), y.mass));
    expect(len3(sub3(p(a2, b2), p(a, b))) / len3(p(a, b))).toBeLessThan(1e-12);
    expect(len3(out.a.vel)).toBeLessThan(40);
  });
});
