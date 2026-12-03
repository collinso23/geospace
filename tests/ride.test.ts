// The Mothership's ride (build order step 10b). Beyond a sighting the player has weighed below zero,
// the two speed up together at G × its weight ÷ gap² (a weight below zero falls toward one above
// zero, which it pushes away); its engines hold the gap, spending charge by the thrust that takes.
// The flip is a half circle round the partner at 5 u/s; then the pair slows, and slow enough, it
// lets go and backs away, leaving the sighting near rest near the point aimed at. Only the player's
// weighing says whether it pushes.

import { describe, expect, it } from 'vitest';
import type { Scenario } from '../src/shared/lab';
import type { Vec3 } from '../src/shared/protocol';
import { scenarioSector } from '../src/sim/scenario';
import { RIDE, UNIT_STATS } from '../src/sim/units';
import { buildSnapshot } from '../src/sim/visibility';
import { World } from '../src/sim/world';

const laws = { G: 1, massScale: 0.15, c: 100 };
const tess = { generator: 'mirrorShape', params: { mirrors: 4, m1: 4, m2: 3, m3: 3, off: 1, omega1: 0.27, omega2: 0.19 }, radius: 24 };
const ring = { generator: 'ringFlow', params: { N: 5, F: 8.5 }, radius: 34 };
type Shape = { generator: string; params: Record<string, number>; radius: number };
const d = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** A Mothership 150 out from a sighting (weighing below zero unless `positive`), weighed by the player as `weighed` (its true weight if not given). */
function world(shape: Shape = tess, opts: { positive?: boolean; weighed?: number | null; units?: Scenario['units'] } = {}): World {
  const w = new World(
    scenarioSector({
      name: 'ride',
      laws,
      edge: 1e6,
      anomalies: [{ id: 'an', ...shape, pos: [0, 0, 0], ...(opts.positive ? {} : { negative: true as const }) }],
      units: opts.units ?? [{ id: 'ms-1', kind: 'mothership', pos: [-150, 0, 40] }],
    }),
  );
  w.step();
  const an = w.anomaly('an')!;
  if (opts.weighed !== null) an.evidence = { ...an.evidence, mass: { value: opts.weighed ?? an.mass, sigma: 5, orbits: 0, observationId: 'obs-test', confidence: 1, grade: 'good', reasons: [] } };
  return w;
}
function until(w: World, ticks: number, done: () => boolean): number {
  for (let t = 0; t < ticks; t++) {
    w.step();
    if (done()) return t;
  }
  return ticks;
}
const ride = (w: World) => w.unit('ms-1')!.order as Extract<NonNullable<ReturnType<World['unit']>>['order'], { type: 'ride' }>;
/** Rides toward `toward` until the pair is moving off. */
function riding(w: World, toward: Vec3 = [5000, 0, 0]): void {
  expect(w.submit({ type: 'ride', unitId: 'ms-1', anomalyId: 'an', toward })).toEqual({ ok: true });
  until(w, 1200, () => ride(w)?.phase === 'riding');
  expect(ride(w).phase).toBe('riding');
}

describe('the Mothership’s ride', () => {
  it('parks beyond the sighting, and the pair speeds up at about G × its weight ÷ gap², the gap held', () => {
    const w = world();
    riding(w);
    const an = w.anomaly('an')!, ms = w.unit('ms-1')!;
    expect(w.events.some((e) => e.type === 'ride' && /it pushes, and the pair is moving off/.test(e.text))).toBe(true);
    until(w, 50, () => false);
    // Speeding up along the way, tick by tick, as the pull at the true distance gives (well under light speed here).
    for (let k = 0; k < 5; k++) {
      const before = an.vel[0];
      w.step();
      const r = d(ms.pos, an.pos);
      expect((an.vel[0] - before) * 10).toBeCloseTo(w.massOf(ms) / (r * r), 1);
      expect(Math.abs(r - w.rideGap(ms, an))).toBeLessThan(0.1 * w.rideGap(ms, an));
      until(w, 100, () => false);
    }
    // Faster than its engines alone would ever take it.
    until(w, 600, () => false);
    expect(Math.hypot(...ms.vel)).toBeGreaterThan(UNIT_STATS.mothership.maxSpeed * 1.5);
    const v = buildSnapshot(w, 1).units.find((u) => u.id === 'ms-1')!;
    expect(v.order).toMatchObject({ type: 'ride', phase: 'riding', anomalyId: 'an', target: [5000, 0, 0] });
    expect(v.order!.ride!.gap).toBeCloseTo(RIDE.standoff, -1);
    expect(v.order!.ride!.speed).toBeGreaterThan(18);
    expect(v.order!.ride!.from + v.order!.ride!.toGo).toBeGreaterThan(4900);
    expect(v.order!.ride!.flipIn).toBeLessThan(v.order!.ride!.toGo);
  });

  it('flipped when its card says, slows to near rest near the point, lets go and backs away clear', () => {
    for (const [shape, toward] of [[tess, [5000, 0, 0]], [ring, [0, 0, -3000]]] as const) {
      const w = world(shape);
      riding(w, toward as unknown as Vec3);
      until(w, 4000, () => (ride(w).seen?.flipIn ?? 1) <= 0);
      expect(w.submit({ type: 'flip', unitId: 'ms-1' })).toEqual({ ok: true });
      w.step();
      expect(ride(w).phase).toBe('flipping');
      until(w, 6000, () => !w.unit('ms-1')!.order);
      const an = w.anomaly('an')!, ms = w.unit('ms-1')!;
      expect(Math.hypot(...an.vel)).toBeLessThan(0.3);
      const aim = toward as unknown as Vec3;
      const far = Math.hypot(...aim);
      // Along the way within 6%; across it within 150 (the half circle throws the pair to one side).
      const along = (an.pos[0] * aim[0] + an.pos[1] * aim[1] + an.pos[2] * aim[2]) / far;
      expect(Math.abs(along - far)).toBeLessThan(0.06 * far);
      expect(Math.sqrt(Math.max(0, an.pos[0] ** 2 + an.pos[1] ** 2 + an.pos[2] ** 2 - along * along))).toBeLessThan(150);
      expect(d(ms.pos, an.pos)).toBeGreaterThan(0.9 * RIDE.clear);
      const said = w.events.filter((e) => e.refs.unitIds?.includes('ms-1') && (e.type === 'ride' || e.type === 'order_completed')).map((e) => e.text);
      expect(said.map((t) => t.replace(/\d+ units on/, 'N units on'))).toEqual([
        'Mothership is beyond Anomaly α: it pushes, and the pair is moving off. Flip when its card says, to come to rest about where you aimed.',
        'Mothership is round to the other side of Anomaly α: the pair is slowing.',
        'The pair has slowed almost to rest, N units on: Mothership lets Anomaly α go and backs away.',
        'Mothership is clear of Anomaly α: the ride is done.',
      ]);
    }
  });

  it('holding the gap costs charge by the mismatch: a heavy partner several times a light one, and it refills after', () => {
    const spent = (shape: Shape) => {
      const w = world(shape);
      riding(w);
      const ms = w.unit('ms-1')!;
      const before = ms.charge!;
      until(w, 600, () => false);
      return { w, used: before - ms.charge! };
    };
    const light = spent(tess), heavy = spent(ring);
    expect(light.used).toBeGreaterThan(0);
    expect(light.used).toBeLessThan(0.04);
    expect(heavy.used).toBeGreaterThan(4 * light.used);
    // Out of charge, the pair parts.
    const ms = heavy.w.unit('ms-1')!;
    ms.charge = 0.001;
    until(heavy.w, 5, () => false);
    expect(ms.order).toBeNull();
    expect(heavy.w.events.at(-1)!.text).toBe('Mothership ran out of charge holding the gap: it lets Anomaly α go, and the pair parts.');
    until(heavy.w, 100, () => false);
    expect(ms.charge).toBeGreaterThan(0.001);
  });

  it('refuses what it can’t do, saying why, by the player’s own weighing', () => {
    expect(world(tess, { weighed: null }).submit({ type: 'ride', unitId: 'ms-1', anomalyId: 'an', toward: [500, 0, 0] })).toEqual({ ok: false, error: 'weigh Anomaly α first: only a weight below zero pushes, and a pair needs a push' });
    expect(world(tess, { positive: true }).submit({ type: 'ride', unitId: 'ms-1', anomalyId: 'an', toward: [500, 0, 0] })).toEqual({ ok: false, error: 'Anomaly α weighs above zero (by your weighing): it pulls, and a pair needs a push' });
    // A weighing that says too heavy is refused (its push would beat the engines at the gap).
    expect(world(ring, { weighed: -25000 }).submit({ type: 'ride', unitId: 'ms-1', anomalyId: 'an', toward: [500, 0, 0] })).toMatchObject({ ok: false, error: expect.stringMatching(/pushes too hard to hold the gap/) });
    const w = world(tess, { units: [{ id: 'ms-1', kind: 'mothership', pos: [-150, 0, 40] }, { id: 'wf-1', kind: 'witness_frame', pos: [-200, 0, 0] }] });
    expect(w.submit({ type: 'ride', unitId: 'wf-1', anomalyId: 'an', toward: [500, 0, 0] })).toMatchObject({ ok: false, error: expect.stringMatching(/needs a mothership/) });
    expect(w.submit({ type: 'ride', unitId: 'ms-1', anomalyId: 'an', toward: [0, 0, 0] })).toEqual({ ok: false, error: 'toward must point away from the sighting: the way the pair goes' });
    expect(w.submit({ type: 'flip', unitId: 'ms-1' })).toEqual({ ok: false, error: "Mothership isn't riding (send it to ride a sighting first)" });
    w.unit('ms-1')!.charge = 0.05;
    expect(w.submit({ type: 'ride', unitId: 'ms-1', anomalyId: 'an', toward: [500, 0, 0] })).toEqual({ ok: false, error: 'Mothership needs more charge to ride; it refills while not riding' });
    w.unit('ms-1')!.charge = 1;
    expect(w.submit({ type: 'ride', unitId: 'ms-1', anomalyId: 'an', toward: [5000, 0, 0] })).toEqual({ ok: true });
    w.step();
    expect(w.submit({ type: 'flip', unitId: 'ms-1' })).toEqual({ ok: false, error: "Mothership isn't riding yet: it is still on its way" });
    until(w, 1200, () => ride(w)?.phase === 'riding');
    expect(w.submit({ type: 'dock', unitIds: ['wf-1'], mothershipId: 'ms-1' })).toEqual({ ok: false, error: 'Mothership is riding: dock before the ride or after it' });
    expect(w.submit({ type: 'flip', unitId: 'ms-1' })).toEqual({ ok: true });
    w.step();
    expect(w.submit({ type: 'flip', unitId: 'ms-1' })).toEqual({ ok: false, error: 'Mothership is flipping already' });
  });

  it('goes round the sighting to its place when it starts on the wrong side, without passing through it', () => {
    const w = world(tess, { units: [{ id: 'ms-1', kind: 'mothership', pos: [-200, 0, 0] }] });
    expect(w.submit({ type: 'ride', unitId: 'ms-1', anomalyId: 'an', toward: [5000, 0, 0] })).toEqual({ ok: true });
    let closest = Infinity;
    until(w, 2000, () => {
      closest = Math.min(closest, d(w.unit('ms-1')!.pos, w.anomaly('an')!.pos));
      return ride(w)?.phase === 'riding';
    });
    expect(ride(w).phase).toBe('riding');
    expect(closest).toBeGreaterThan(w.anomaly('an')!.def.radius + UNIT_STATS.mothership.radius);
  });
});
