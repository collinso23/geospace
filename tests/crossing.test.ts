// Crossing (build order step 10c, Part 3). A ship past a galaxy's rim moving out goes into the gap
// beyond it; a Mothership goes with whatever is docked in it and the partner it rides. From the gap
// it comes back in through the rim it left by, or, within 30° of the line to the other galaxy,
// reaches that galaxy's rim and goes in. A ride's point may lie in the other galaxy: the order is
// refused outside the cone, and warns (step 11e) short of charge for the way, or (by a rim sounding) too
// slow to get out.
// Sightings that leave by themselves still leave for good, and each world's books close across
// everything that crosses.

import { describe, expect, it } from 'vitest';
import type { Command, RimSounding, UnitKind, Vec3 } from '../src/shared/protocol';
import { scenarioSector } from '../src/sim/scenario';
import { worldTotals } from '../src/sim/totals';
import { Universe } from '../src/sim/universe';
import { buildUniverseSnapshot } from '../src/sim/visibility';
import type { World } from '../src/sim/world';

const laws = { G: 1, massScale: 0.15, c: 100 };
const tess = { generator: 'mirrorShape', params: { mirrors: 4, m1: 4, m2: 3, m3: 3, off: 1, omega1: 0.27, omega2: 0.19 }, radius: 24 };
const ring = { generator: 'ringFlow', params: { N: 5, F: 8.5 }, radius: 34 };
const fleet: UnitKind[] = ['parallax_scout', 'parallax_scout', 'witness_frame', 'gravimeter', 'tender', 'anchor', 'flow_probe'];

/** A galaxy of edge 3,500 (escape 40) by a short name. */
const galaxy = (id: string, name: string, anomalies: Parameters<typeof scenarioSector>[0]['anomalies'], units: Parameters<typeof scenarioSector>[0]['units']) => ({
  ...scenarioSector({ name, laws, edge: 3500, anomalies, units }),
  id,
  name,
  ...(id === 'g2' ? { idPrefix: 'g2-' } : {}),
});

interface Setup {
  /** Where the partner starts in galaxy one (the Mothership 150 behind it). */
  start?: Vec3;
  shape?: { generator: string; params: Record<string, number>; radius: number };
  docked?: number;
  /** A sighting far off in each galaxy, for the books. */
  others?: boolean;
  seed?: string;
}

/** Two galaxies (edge 3,500, escape 40), galaxy two along +x; a Mothership beside a weighed negative sighting, its fleet docked. */
function pair({ start = [0, 0, 0], shape = tess, docked = 0, others = false, seed = 'cross' }: Setup = {}) {
  const units: { id: string; kind: UnitKind; pos: Vec3 }[] = [{ id: 'ms-1', kind: 'mothership', pos: [start[0] - 150, start[1], start[2] + 40] as Vec3 }];
  for (let i = 0; i < docked; i++) units.push({ id: `d${i}`, kind: fleet[i], pos: units[0].pos });
  const g1 = galaxy('g1', 'one', [{ id: 'an', ...shape, pos: start, negative: true }, ...(others ? [{ id: 'far', ...ring, pos: [-2500, 0, 1500] as Vec3 }] : [])], units);
  const g2 = galaxy('g2', 'two', others ? [{ id: 'g2-far', ...ring, pos: [0, 0, 2500] as Vec3 }] : [], []);
  const u = Universe.of([g1, g2], seed, { toward: [1, 0, 0] });
  const w1 = u.galaxies[0].world;
  for (const d of w1.units) if (d.id !== 'ms-1') d.dockedIn = 'ms-1';
  u.step();
  for (const w of u.worlds()) for (const a of w.anomalies) a.life = a.lifeMax = Infinity; // the trip, not the sightings' lives
  const an = w1.anomaly('an')!;
  an.evidence = { ...an.evidence, mass: { value: an.mass, sigma: 5, orbits: 0, observationId: 'o', confidence: 1, grade: 'good', reasons: [] } };
  return u;
}

const holding = (u: Universe, id: string): World[] => u.worlds().filter((w) => w.unit(id) ?? w.anomaly(id));
const where = (u: Universe, id: string): World => {
  const ws = holding(u, id);
  expect(ws).toHaveLength(1);
  return ws[0];
};
const crossings = (u: Universe) => u.player.events.filter((e) => e.type === 'crossing').map((e) => e.text);
/** An order given, and the tick it takes to apply; what it said. */
const order = (u: Universe, cmd: Command) => {
  const r = u.submit(cmd);
  u.step();
  return r;
};
const rideSaid = (u: Universe) => u.player.events.filter((e) => e.type === 'order_issued').at(-1)?.text;
const dist = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** Runs a ride until it ends (or `most` ticks), each tick's crossing checked against every world's books. */
function ride(u: Universe, most: number, each?: (t: number) => void): number {
  let t = 0;
  for (; t < most && where(u, 'ms-1').unit('ms-1')!.order; t++) {
    u.advance();
    const before = u.worlds().map((w) => worldTotals(w));
    u.cross();
    u.worlds().forEach((w, i) => {
      const a = before[i], b = worldTotals(w);
      // Each world's totals carry on across whatever crossed (what left is on its books, what came in is off them).
      expect(Math.abs(b.energy - a.energy)).toBeLessThan(1e-9 * (1 + a.energyScale + b.energyScale));
      for (let k = 0; k < 3; k++) expect(Math.abs(b.momentum[k] - a.momentum[k])).toBeLessThan(1e-9 * (1 + a.momentumScale + b.momentumScale));
    });
    each?.(t);
  }
  return t;
}

describe('crossing to another galaxy', () => {
  it('a pair crosses and comes to rest in galaxy two, its docked fleet with it, and the books close', () => {
    const u = pair({ docked: 7, others: true });
    expect(order(u, { type: 'ride', unitId: 'ms-1', anomalyId: 'an', target: [0, 0, 0], galaxy: 'g2' })).toMatchObject({ ok: true });
    expect(rideSaid(u)).toMatch(/to the point chosen in two, across the gap\. Holding the gap across takes about \d+% of its charge\. No rim sounding is near where the pair goes out: if it meets the rim too slowly, it turns back/);
    const seen = new Set<string>();
    const ticks = ride(u, 12000, () => {
      const w = where(u, 'ms-1');
      seen.add(w.sector.id);
      expect(holding(u, 'an')).toEqual([w]); // the partner always with it
      for (let i = 0; i < 7; i++) expect(holding(u, `d${i}`)).toEqual([w]);
      if (w.sector.id === 'g1:gap' && !seen.has('snap')) {
        seen.add('snap');
        const s = buildUniverseSnapshot(u, 1);
        expect(s.units.find((x) => x.id === 'ms-1')?.galaxy).toBe('g1:gap');
        expect(s.anomalies.find((x) => x.id === 'an')?.galaxy).toBe('g1:gap');
      }
    });
    expect([...seen].filter((s) => s !== 'snap')).toEqual(['g1', 'g1:gap', 'g2']);
    expect(ticks).toBeLessThan(12000);
    const g2 = where(u, 'ms-1');
    expect(g2.sector.id).toBe('g2');
    const ms = g2.unit('ms-1')!, an = g2.anomaly('an')!;
    expect(ms.order).toBeNull();
    expect(g2.units.filter((x) => x.dockedIn === 'ms-1')).toHaveLength(7);
    // At rest near the point chosen: within a few percent of a trip of 37,000.
    expect(dist(an.pos, [0, 0, 0])).toBeLessThan(1000);
    expect(Math.hypot(...an.vel)).toBeLessThan(2);
    const said = crossings(u);
    expect(said).toHaveLength(2);
    expect(said[0]).toMatch(/^Mothership and Anomaly α \(.*docked\) have left one: out past its rim, into the gap, on a line that reaches two\.$/);
    expect(said[1]).toMatch(/have reached two: in through its rim, from the gap\.$/);
    // The gap is empty again and asleep; galaxy one, left with nothing of the player's, sleeps.
    const gap = u.galaxy('g1')!.gap!;
    expect(gap.units).toEqual([]);
    expect(u.awake(gap)).toBe(false);
    expect(u.awake(u.galaxy('g1')!.world)).toBe(false);
  });

  it('refuses a crossing outside the cone; warns of one short of charge, or too slow for the rim where it was sounded (step 11e)', () => {
    const u = pair();
    const ride = (target: Vec3, galaxy = 'g2') => u.submit({ type: 'ride', unitId: 'ms-1', anomalyId: 'an', target, galaxy });
    expect(ride([0, 6000, 0])).toEqual({ ok: false, error: expect.stringMatching(/only within 30° of the line to it/) });
    expect(ride([0, 0, 0], 'g3')).toEqual({ ok: false, error: 'unknown galaxy g3' });
    // A heavy partner: the gap can be held round the flip only so fast (step 11's playtest), slower than
    // the rim lets out. It goes ahead, warned.
    const heavy = pair({ shape: ring });
    expect(heavy.submit({ type: 'ride', unitId: 'ms-1', anomalyId: 'an', target: [0, 0, 0], galaxy: 'g2' })).toMatchObject({ ok: true, note: expect.stringMatching(/With these weights Mothership can hold the pair only to about \d+ u\/s, so it flips early and glides the rest of the way: it may come to rest short of the point, and if that is slower than the rim lets out, the pair turns back at the rim and parts\./) });
    // One that would take more than a full charge holding the gap says so.
    const drained = pair();
    drained.galaxies[0].world.unit('ms-1')!.charge = 0.2;
    expect(drained.submit({ type: 'ride', unitId: 'ms-1', anomalyId: 'an', target: [0, 0, 0], galaxy: 'g2' })).toMatchObject({ ok: true, note: expect.stringMatching(/would take about \d+% of Mothership.*charge \(by your weighing\), and it has 20%: it may run out in the gap, and then the pair parts\./) });
    // The rim sounded along the way out: from too near it the pair meets it too slowly.
    const near = pair({ start: [2500, 0, 0] }), back = pair({ start: [-1000, 0, 0] });
    const sounding: RimSounding = { id: 'rs-1', tick: 0, unitId: 'gm', direction: [1, 0, 0], begins: 3500, at: [3500, 0, 0], escape: 40, sigma: 1, thin: false, speed: 30, climbed: 4, galaxy: 'g1' };
    near.player.rimSoundings.push(sounding);
    back.player.rimSoundings.push(sounding);
    expect(near.submit({ type: 'ride', unitId: 'ms-1', anomalyId: 'an', target: [0, 0, 0], galaxy: 'g2' })).toMatchObject({ ok: true, note: expect.stringMatching(/meet the rim, where it was sounded that way, at about \d+ units\/s, short of the 45 it needs to get out: it may turn back, and the pair part\. Starting the ride farther back gives it more speed\./) });
    expect(order(back, { type: 'ride', unitId: 'ms-1', anomalyId: 'an', target: [0, 0, 0], galaxy: 'g2' })).toMatchObject({ ok: true });
    expect(rideSaid(back)).toMatch(/By the rim sounded that way, the pair meets it at about \d+ units\/s, enough to get out\./);
  });

  it('a departure outside the cone carries on into empty space, and a ride brings it back', () => {
    const u = pair();
    // The rim sounded that way: the ride allows for the climb out, and for the way back in.
    u.player.rimSoundings.push({ id: 'rs-1', tick: 0, unitId: 'gm', direction: [-1, 0, 0], begins: 3500, at: [-3500, 0, 0], escape: 40, sigma: 1, thin: false, speed: 30, climbed: 4, galaxy: 'g1' });
    expect(order(u, { type: 'ride', unitId: 'ms-1', anomalyId: 'an', target: [-15000, 0, 0] })).toEqual({ ok: true });
    ride(u, 12000);
    expect(crossings(u)).toEqual([expect.stringMatching(/have left one: out past its rim, into the gap, on a line that reaches no galaxy: into empty space, unless turned back\.$/)]);
    let w = where(u, 'ms-1');
    expect(w.sector.id).toBe('g1:gap');
    expect(w.unit('ms-1')!.order).toBeNull();
    expect(dist(w.anomaly('an')!.pos, [-15000, 0, 0])).toBeLessThan(600);
    // Charged again, it rides back in to the middle.
    for (let t = 0; t < 1200; t++) u.step();
    expect(order(u, { type: 'ride', unitId: 'ms-1', anomalyId: 'an', target: [0, 0, 0] })).toEqual({ ok: true });
    ride(u, 12000);
    expect(crossings(u).at(-1)).toMatch(/are back in through one’s rim, from the gap\.$/);
    w = where(u, 'ms-1');
    expect(w.sector.id).toBe('g1');
    expect(w.unit('ms-1')!.order).toBeNull();
    expect(dist(w.anomaly('an')!.pos, [0, 0, 0])).toBeLessThan(600);
    expect(u.galaxy('g2')!.world.tick).toBe(0); // never woken
  });

  it('a flung ship crosses at a thin place, and bounces back where the rim is deep', () => {
    const lobes = Universe.of([galaxy('g1', 'one', [], []), galaxy('g2', 'two', [], [])], 'fling').galaxies[0].world.rim()!.lobes;
    // Deep: the direction farthest from every thin place.
    const dirs: Vec3[] = [];
    for (const x of [-1, 0, 1]) for (const y of [-1, 0, 1]) for (const z of [-1, 0, 1]) if (x || y || z) dirs.push([x, y, z].map((v) => v / Math.hypot(x, y, z)) as Vec3);
    const nearest = (d: Vec3) => Math.max(...lobes.map((l) => d[0] * l.dir[0] + d[1] * l.dir[1] + d[2] * l.dir[2]));
    const deep = dirs.reduce((a, b) => (nearest(b) < nearest(a) ? b : a));
    expect(nearest(deep)).toBeLessThan(Math.cos(Math.PI / 4));
    const fling = (dir: Vec3) => {
      const at = (r: number) => dir.map((v) => v * r) as Vec3;
      const scout = { id: 'sc-1', kind: 'parallax_scout' as const, pos: at(3500.5) };
      const u = Universe.of([galaxy('g1', 'one', [], [scout]), galaxy('g2', 'two', [], [])], 'fling', { toward: dir });
      const s = u.galaxies[0].world.unit('sc-1')!;
      s.vel = at(38); // faster than a thin place lets out (31.8), slower than the deep rim (40)
      expect(u.submit({ type: 'move', unitIds: ['sc-1'], target: at(37000) })).toEqual({ ok: true });
      for (let t = 0; t < 20000 && where(u, 'sc-1').sector.id !== 'g2'; t++) {
        u.step();
        if (t === 100 && where(u, 'sc-1').sector.id === 'g1') break; // turned back
      }
      return u;
    };
    const thin = fling(lobes[0].dir);
    expect(where(thin, 'sc-1').sector.id).toBe('g2');
    expect(crossings(thin)).toEqual([expect.stringMatching(/^Parallax Scout.* has left one: out past its rim, into the gap, on a line that reaches two\.$/), expect.stringMatching(/has reached two: in through its rim, from the gap\.$/)]);
    // The move ended at the far rim (a point in galaxy one's frame means nothing in two's).
    expect(where(thin, 'sc-1').unit('sc-1')!.order).toBeNull();
    const deepRun = fling(deep);
    expect(where(deepRun, 'sc-1').sector.id).toBe('g1');
    expect(crossings(deepRun)).toEqual([]);
  });

  it('a sighting leaving by itself is gone for good: nothing of it in the gap', () => {
    const u = Universe.of([galaxy('g1', 'one', [{ id: 'lone', ...tess, pos: [3500.5, 0, 0] }], [{ id: 'wf-1', kind: 'witness_frame', pos: [0, 0, 0] }]), galaxy('g2', 'two', [], [])], 'lone', { toward: [1, 0, 0] });
    const w1 = u.galaxies[0].world;
    w1.anomaly('lone')!.vel = [50, 0, 0];
    for (let t = 0; t < 100; t++) u.step();
    expect(w1.anomaly('lone')!.left).toBe(true);
    expect(holding(u, 'lone')).toEqual([w1]); // kept in its galaxy's record, gone from space
    for (const g of u.galaxies) expect(g.gap!.anomalies).toEqual([]);
    expect(crossings(u)).toEqual([]);
  });
});
