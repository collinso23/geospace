// The Mothership's ride (build order steps 10b and 10c). Beyond a sighting the player has weighed
// below zero, the two speed up together at G × its weight ÷ gap² (a weight below zero falls toward
// one above zero, which it pushes away); its engines hold the gap, spending charge by the thrust
// that takes. It flips by itself (a half circle round its partner at 5 u/s, mirrored about the
// side) when the pair must start slowing, and lets go at the target, leaving the sighting near rest;
// Stop flips at once. The riding Mothership and every ship docked in it count as at work on its
// partner. Its weight is its hull's (1,500) and every docked ship's, and its engines push the hull
// alone at 4 u/s². Only the player's weighing says whether it pushes.

import { describe, expect, it } from 'vitest';
import type { Scenario } from '../src/shared/lab';
import type { Vec3 } from '../src/shared/protocol';
import { scenarioSector } from '../src/sim/scenario';
import { RIDE, UNIT_STATS, engines } from '../src/sim/units';
import { buildSnapshot } from '../src/sim/visibility';
import { Universe } from '../src/sim/universe';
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
/** Rides to `target` until the pair is moving off. */
function riding(w: World, target: Vec3 = [5000, 0, 0]): string {
  // A long ride with a heavy partner goes ahead warned of its charge (step 11e).
  const r = w.submit({ type: 'ride', unitId: 'ms-1', anomalyId: 'an', target });
  expect(r).toMatchObject({ ok: true });
  until(w, 1200, () => ride(w)?.phase === 'riding');
  expect(ride(w).phase).toBe('riding');
  return (r.ok && r.note) || '';
}
/** Where the sighting came to rest, along the way to `aim` and across it. */
function landed(w: World, aim: Vec3): { along: number; across: number } {
  const p = w.anomaly('an')!.pos, far = Math.hypot(...aim);
  const along = (p[0] * aim[0] + p[1] * aim[1] + p[2] * aim[2]) / far;
  return { along: along / far - 1, across: Math.sqrt(Math.max(0, p[0] ** 2 + p[1] ** 2 + p[2] ** 2 - along * along)) };
}

describe('the Mothership’s ride', () => {
  it('parks beyond the sighting, and the pair speeds up at about G × its weight ÷ gap², the gap held', () => {
    const w = world();
    riding(w, [20000, 0, 0]);
    const an = w.anomaly('an')!, ms = w.unit('ms-1')!;
    expect(w.events.some((e) => e.type === 'ride' && /it pushes, and the pair is moving off/.test(e.text))).toBe(true);
    until(w, 50, () => false);
    // Speeding up, tick by tick, as the pull at the true distance gives (well under light speed here;
    // early on part of it leans across the way, straightening the line).
    for (let k = 0; k < 5; k++) {
      const before = [...an.vel] as Vec3;
      w.step();
      const r = d(ms.pos, an.pos);
      expect(d(an.vel, before) * 10).toBeCloseTo(w.massOf(ms) / (r * r), 1);
      expect(Math.abs(r - w.rideGap(ms, an))).toBeLessThan(0.1 * w.rideGap(ms, an));
      until(w, 100, () => false);
    }
    // Faster than its engines alone would ever take it.
    until(w, 400, () => false);
    expect(Math.hypot(...ms.vel)).toBeGreaterThan(UNIT_STATS.mothership.maxSpeed * 1.5);
    const v = buildSnapshot(w, 1).units.find((u) => u.id === 'ms-1')!;
    expect(v.order).toMatchObject({ type: 'ride', phase: 'riding', anomalyId: 'an', target: [20000, 0, 0] });
    expect(v.order!.ride!.gap).toBeCloseTo(RIDE.standoff, -1);
    expect(v.order!.ride!.speed).toBeGreaterThan(18);
    expect(v.order!.ride!.from + v.order!.ride!.toGo).toBeGreaterThan(19900);
    expect(v.order!.ride!.flipIn).toBeLessThan(v.order!.ride!.toGo);
  });

  it('flips by itself, slows to near rest near the target, lets go and backs away clear', () => {
    for (const [shape, target] of [[tess, [5000, 0, 0]], [ring, [0, 0, -3000]], [tess, [1500, 0, 0]]] as const) {
      const w = world(shape);
      riding(w, target as unknown as Vec3);
      until(w, 6000, () => ride(w)?.phase === 'flipping');
      expect(ride(w).phase).toBe('flipping');
      until(w, 8000, () => !w.unit('ms-1')!.order);
      const an = w.anomaly('an')!, ms = w.unit('ms-1')!;
      expect(Math.hypot(...an.vel)).toBeLessThan(0.3);
      // Along the way within 2% (it checks its stop as it slows, step 11's playtest); across it within
      // 450 or a fifth of the way, whichever is more (the half circle throws the pair to one side, a heavy
      // partner's farther).
      const at = landed(w, target as unknown as Vec3);
      expect(Math.abs(at.along)).toBeLessThan(0.02);
      expect(at.across).toBeLessThan(Math.max(450, 0.2 * Math.hypot(...(target as unknown as Vec3))));
      expect(d(ms.pos, an.pos)).toBeGreaterThan(0.9 * RIDE.clear);
      const said = w.events.filter((e) => e.refs.unitIds?.includes('ms-1') && (e.type === 'ride' || e.type === 'order_completed')).map((e) => e.text);
      expect(said.slice(0, -1).map((t) => t.replace(/\d+ units on/, 'N units on'))).toEqual([
        'Mothership is beyond Anomaly α: it pushes, and the pair is moving off. It flips by itself to come to rest at the point.',
        'Mothership flips round Anomaly α: the pair slows from here, to come to rest at the point.',
        'Mothership is round to the other side of Anomaly α: the pair is slowing.',
        'The pair has slowed almost to rest, N units on: Mothership lets Anomaly α go and backs away.',
      ]);
      // Its last words say where its partner came to rest against the point (step 11's playtest).
      expect(said.at(-1)).toMatch(/^Mothership is clear of Anomaly α: the ride is done, and Anomaly α has come to rest (at the point|about \d+ (short of|past) the point)\.$/);
    }
  });

  it('stopped, it flips at once and the pair comes to rest well short of the target', () => {
    const w = world();
    riding(w, [5000, 0, 0]);
    until(w, 600, () => false);
    expect(w.submit({ type: 'stopRide', unitId: 'ms-1' })).toEqual({ ok: true });
    w.step();
    expect(ride(w).phase).toBe('flipping');
    expect(w.events.some((e) => e.text === 'Mothership stops the ride: round Anomaly α now, and the pair slows to rest from here.')).toBe(true);
    until(w, 6000, () => !w.unit('ms-1')!.order);
    const an = w.anomaly('an')!;
    expect(Math.hypot(...an.vel)).toBeLessThan(0.3);
    expect(an.pos[0]).toBeLessThan(3500);
  });

  it('riding counts as work on its partner: the riding Mothership and each ship docked in it', () => {
    const rateWith = (docked: Scenario['units']) => {
      const w = world(tess, { units: [{ id: 'ms-1', kind: 'mothership', pos: [-150, 0, 40] }, ...docked] });
      if (docked.length) {
        expect(w.submit({ type: 'dock', unitIds: docked.map((u) => u.id), mothershipId: 'ms-1' })).toEqual({ ok: true });
        until(w, 1500, () => docked.every((u) => w.unit(u.id)!.dockedIn === 'ms-1'));
      }
      const before = w.anomaly('an')!.rate;
      riding(w);
      until(w, 20, () => false);
      return { before, riding: w.anomaly('an')!.rate };
    };
    const alone = rateWith([]);
    expect(alone.before).toBe(1);
    expect(alone.riding).toBeCloseTo(0.85, 6);
    const crewed = rateWith([
      { id: 'wf-1', kind: 'witness_frame', pos: [-200, 0, 60] },
      { id: 'tnd-1', kind: 'tender', pos: [-200, 0, 20] },
    ]);
    expect(crewed.riding).toBeCloseTo(0.85 ** 3, 6);
  });

  it('weighs its hull and what it carries: a fuller hold pulls the pair harder and pushes the Mothership more slowly', () => {
    const w = world(tess, { units: [{ id: 'ms-1', kind: 'mothership', pos: [-150, 0, 40] }, { id: 'anc-1', kind: 'anchor', pos: [-200, 0, 0] }] });
    const ms = w.unit('ms-1')!;
    expect(UNIT_STATS.mothership.mass).toBe(1500);
    // Its full charge weighs 0.03 (energy weighs, step 11f).
    expect(engines(ms)).toBeCloseTo((4 * 1500) / 1500.03, 9);
    expect(w.submit({ type: 'dock', unitIds: ['anc-1'], mothershipId: 'ms-1' })).toEqual({ ok: true });
    until(w, 1500, () => w.unit('anc-1')!.dockedIn === 'ms-1');
    w.step();
    expect(w.massOf(ms)).toBeCloseTo(1750, 0);
    expect(engines(ms)).toBeCloseTo((4 * 1500) / 1750, 2);
  });

  it('holding the gap costs charge by the mismatch: a heavy partner several times a light one, and it refills after', () => {
    const spent = (shape: Shape) => {
      const w = world(shape);
      riding(w, [50000, 0, 0]);
      const ms = w.unit('ms-1')!;
      const before = ms.charge!;
      until(w, 600, () => false);
      return { w, used: before - ms.charge! };
    };
    const light = spent(tess), heavy = spent(ring);
    expect(light.used).toBeGreaterThan(0);
    expect(light.used).toBeLessThan(0.06);
    expect(heavy.used).toBeGreaterThan(3 * light.used);
    // Out of charge, the pair parts.
    const ms = heavy.w.unit('ms-1')!;
    ms.charge = 0.001;
    until(heavy.w, 5, () => false);
    expect(ms.order).toBeNull();
    expect(heavy.w.events.at(-1)!.text).toBe('Mothership ran out of charge holding the gap: it lets Anomaly α go, and the pair parts.');
    until(heavy.w, 100, () => false);
    expect(ms.charge).toBeGreaterThan(0.001);
  });

  it('a push from 72% of its engines goes ahead, warned; past what the flip can be held at, or past them, it is refused (step 11e; step 11’s playtest)', () => {
    const at = (share: number) => {
      const w = world(ring);
      const m = w.unit('ms-1')!, gap = w.rideGap(m, w.anomaly('an')!);
      const an = w.anomaly('an')!;
      an.evidence = { ...an.evidence, mass: { ...an.evidence.mass!, value: -(share * engines(m) * gap * gap + w.massOf(m)) } };
      return w.submit({ type: 'ride', unitId: 'ms-1', anomalyId: 'an', target: [500, 0, 0] });
    };
    expect(at(0.8)).toMatchObject({ ok: true, note: expect.stringMatching(/^Anomaly α pushes nearly as hard as Mothership's engines can hold the gap \(about [\d.]+ u\/s² by your weighing, against engines of 4\.0\): if it weighs more than you measured, the gap may not hold\./) });
    expect(at(0.6)).not.toMatchObject({ note: expect.stringMatching(/pushes nearly as hard/) });
    // Going round it to slow the pair takes a little more again: past what that leaves, the pair could never be brought to rest.
    expect(at(0.95)).toMatchObject({ ok: false, error: expect.stringMatching(/pushes so hard that Mothership couldn't hold the gap going round it to slow the pair .*: the pair could never be brought to rest$/) });
    expect(at(1.05)).toMatchObject({ ok: false, error: expect.stringMatching(/pushes too hard to hold the gap/) });
  });

  it('a long ride with a heavy partner goes ahead, warned of its charge (step 11e)', () => {
    const r = world(ring).submit({ type: 'ride', unitId: 'ms-1', anomalyId: 'an', target: [50000, 0, 0] });
    expect(r).toMatchObject({ ok: true, note: expect.stringMatching(/Holding the gap would take about \d+% of Mothership's charge \(by your weighing\), and it has 100%: it may run out, and then the pair parts\./) });
    expect(world(tess).submit({ type: 'ride', unitId: 'ms-1', anomalyId: 'an', target: [5000, 0, 0] })).toEqual({ ok: true });
  });

  it('refuses what it can’t do, saying why, by the player’s own weighing', () => {
    expect(world(tess, { weighed: null }).submit({ type: 'ride', unitId: 'ms-1', anomalyId: 'an', target: [500, 0, 0] })).toEqual({ ok: false, error: 'weigh Anomaly α first: only a weight below zero pushes, and a pair needs a push' });
    expect(world(tess, { positive: true }).submit({ type: 'ride', unitId: 'ms-1', anomalyId: 'an', target: [500, 0, 0] })).toEqual({ ok: false, error: 'Anomaly α weighs above zero (by your weighing): it pulls, and a pair needs a push' });
    // A weighing that says too heavy is refused (its push would beat the engines at the gap).
    expect(world(ring, { weighed: -25000 }).submit({ type: 'ride', unitId: 'ms-1', anomalyId: 'an', target: [500, 0, 0] })).toMatchObject({ ok: false, error: expect.stringMatching(/pushes too hard to hold the gap/) });
    const w = world(tess, { units: [{ id: 'ms-1', kind: 'mothership', pos: [-150, 0, 40] }, { id: 'wf-1', kind: 'witness_frame', pos: [-200, 0, 0] }] });
    expect(w.submit({ type: 'ride', unitId: 'wf-1', anomalyId: 'an', target: [500, 0, 0] })).toMatchObject({ ok: false, error: expect.stringMatching(/needs a mothership/) });
    expect(w.submit({ type: 'ride', unitId: 'ms-1', anomalyId: 'an', target: [0, 0, 0] })).toEqual({ ok: false, error: 'target must be away from the sighting: where the pair goes' });
    expect(w.submit({ type: 'stopRide', unitId: 'ms-1' })).toEqual({ ok: false, error: "Mothership isn't riding" });
    w.unit('ms-1')!.charge = 0.05;
    expect(w.submit({ type: 'ride', unitId: 'ms-1', anomalyId: 'an', target: [500, 0, 0] })).toEqual({ ok: false, error: 'Mothership needs more charge to ride; it refills while not riding' });
    w.unit('ms-1')!.charge = 1;
    expect(w.submit({ type: 'ride', unitId: 'ms-1', anomalyId: 'an', target: [5000, 0, 0] })).toEqual({ ok: true });
    w.step();
    expect(w.submit({ type: 'stopRide', unitId: 'ms-1' })).toEqual({ ok: false, error: "Mothership isn't riding yet: it is still on its way (Hold cancels the order)" });
    until(w, 1200, () => ride(w)?.phase === 'riding');
    expect(w.submit({ type: 'dock', unitIds: ['wf-1'], mothershipId: 'ms-1' })).toEqual({ ok: false, error: 'Mothership is riding: dock before the ride or after it' });
    expect(w.submit({ type: 'stopRide', unitId: 'ms-1' })).toEqual({ ok: true });
    w.step();
    expect(w.submit({ type: 'stopRide', unitId: 'ms-1' })).toEqual({ ok: false, error: 'Mothership is already bringing the pair to rest' });
  });

  it('goes round the sighting to its place when it starts on the wrong side, without passing through it', () => {
    const w = world(tess, { units: [{ id: 'ms-1', kind: 'mothership', pos: [-200, 0, 0] }] });
    expect(w.submit({ type: 'ride', unitId: 'ms-1', anomalyId: 'an', target: [5000, 0, 0] })).toEqual({ ok: true });
    let closest = Infinity;
    until(w, 2000, () => {
      closest = Math.min(closest, d(w.unit('ms-1')!.pos, w.anomaly('an')!.pos));
      return ride(w)?.phase === 'riding';
    });
    expect(ride(w).phase).toBe('riding');
    expect(closest).toBeGreaterThan(w.anomaly('an')!.def.radius + UNIT_STATS.mothership.radius);
  });
});

describe('ships still on their way to dock when a ride is ordered (step 11, the small pieces)', () => {
  /** The Mothership, a Flow Probe beside it docked, and a Witness Frame far off ordered to dock. */
  function docking(): World {
    const w = world(tess, {
      units: [
        { id: 'ms-1', kind: 'mothership', pos: [-150, 0, 40] },
        { id: 'fp-1', kind: 'flow_probe', pos: [-150, 0, 140] },
        { id: 'wf-1', kind: 'witness_frame', pos: [-1500, 0, 40] },
      ],
    });
    expect(w.submit({ type: 'dock', unitIds: ['fp-1'], mothershipId: 'ms-1' }).ok).toBe(true);
    until(w, 3000, () => !!w.unit('fp-1')!.dockedIn);
    expect(w.unit('fp-1')!.dockedIn).toBe('ms-1');
    return w;
  }
  const said = (w: World) => w.events.filter((e) => e.text.includes('not yet aboard'));

  it('say so: in the order’s note at once, and in the chronicle as the order is carried out', () => {
    const w = docking();
    expect(w.submit({ type: 'dock', unitIds: ['wf-1'], mothershipId: 'ms-1' }).ok).toBe(true);
    w.step();
    const words = `${w.unit('wf-1')!.name}: still on its way to dock in ${w.unit('ms-1')!.name}, not yet aboard.`;
    expect(Universe.single(w).submit({ type: 'ride', unitId: 'ms-1', anomalyId: 'an', target: [5000, 0, 0] })).toEqual({ ok: true, note: words });
    expect(said(w)).toHaveLength(0);
    w.step();
    expect(said(w).map((e) => [e.type, e.text, e.refs.unitIds])).toEqual([['ride', words, ['wf-1']]]);
    // What happens is unchanged: the ride goes on, and the Witness Frame keeps its order.
    expect(ride(w).phase).toBe('travel');
    expect(w.unit('wf-1')!.order?.type).toBe('dock');
  });

  it('a dock order given in the same tick as the ride counts: both are carried out on the next', () => {
    const w = docking();
    const u = Universe.single(w);
    expect(u.submit({ type: 'dock', unitIds: ['wf-1'], mothershipId: 'ms-1' }).ok).toBe(true);
    const words = `${w.unit('wf-1')!.name}: still on its way to dock in ${w.unit('ms-1')!.name}, not yet aboard.`;
    expect(u.submit({ type: 'ride', unitId: 'ms-1', anomalyId: 'an', target: [5000, 0, 0] })).toEqual({ ok: true, note: words });
    w.step();
    expect(said(w).map((e) => e.text)).toEqual([words]);
  });

  it('say nothing when every ship is aboard or none was ordered to dock', () => {
    const w = docking();
    expect(Universe.single(w).submit({ type: 'ride', unitId: 'ms-1', anomalyId: 'an', target: [5000, 0, 0] })).toEqual({ ok: true });
    w.step();
    expect(said(w)).toHaveLength(0);
  });
});
