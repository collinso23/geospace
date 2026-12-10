// The path ahead (build order step 10c, Part 5): where a sighting will coast, or where a riding pair
// is going, from the player's view alone. Where everything is known it agrees with the sim; what it
// leaves out it names; a weight nobody has weighed changes nothing in it (pillar 5).

import { describe, expect, it } from 'vitest';
import { ClientStore } from '../src/client/store';
import { pathAheadFor } from '../src/client/pathAheadView';
import type { AnomalyView, GalaxyInfo, RimSounding, Snapshot, UnitView, Vec3 } from '../src/shared/protocol';
import { pathAhead, type PathAhead, type PathView } from '../src/sim/pathAhead';
import { scenarioSector } from '../src/sim/scenario';
import { buildSnapshot } from '../src/sim/visibility';
import { World } from '../src/sim/world';

const laws = { G: 1, massScale: 0.15, c: 100 };
const tess = { generator: 'mirrorShape', params: { mirrors: 4, m1: 4, m2: 3, m3: 3, off: 1, omega1: 0.27, omega2: 0.19 }, radius: 24 };
const ring = { generator: 'ringFlow', params: { N: 5, F: 8.5 }, radius: 34 };
const sounded = (direction: Vec3, begins = 3500, escape = 40): RimSounding => ({ id: 'rs', tick: 0, unitId: 'gm', direction, begins, at: direction.map((x) => x * begins) as Vec3, escape, sigma: 1, thin: false, speed: 30, climbed: 4 });

type Anomaly = Parameters<typeof scenarioSector>[0]['anomalies'][number];

/** A world of these sightings (rim 3,500 out, no thin places), weighed exactly unless named in \`unweighed\`. */
function world(anomalies: Anomaly[], unweighed: string[] = []): World {
  const w = new World({ ...scenarioSector({ name: 'p', laws, edge: 3500, anomalies, units: [{ id: 'wf-1', kind: 'witness_frame', pos: [-1500, 0, 0] }] }), rim: { thin: false } });
  w.step();
  for (const a of w.anomalies) {
    a.life = a.lifeMax = Infinity;
    if (!unweighed.includes(a.def.id)) a.evidence = { ...a.evidence, mass: { value: a.mass, sigma: 1, orbits: 1, observationId: 'o', confidence: 1, grade: 'good', reasons: [] } };
  }
  return w;
}

const viewOf = (w: World, rimSoundings: RimSounding[] = []): PathView => {
  const s = buildSnapshot(w, 1);
  return { units: s.units, anomalies: s.anomalies, rimSoundings, G: w.laws.G, c: w.laws.c, radius: w.sector.radius };
};

const path = (id: string, v: PathView): PathAhead => {
  const p = pathAhead(id, v);
  if (typeof p === 'string') throw new Error(p);
  return p;
};

/** The farthest the sim's sighting strays from the path, a point a second, for as long as the path goes. */
function strays(w: World, id: string, p: PathAhead): number {
  let worst = 0;
  for (let i = 1; i < p.points.length; i++) {
    for (let k = 0; k < 10; k++) w.step();
    const an = w.anomaly(id)!;
    if (an.left) break;
    worst = Math.max(worst, Math.hypot(...an.pos.map((x, j) => x - p.points[i][j])));
  }
  return worst;
}

describe('the path ahead', () => {
  it('agrees with the sim where everything is known: a fall past a heavy flow, a weight below zero beside one', () => {
    for (const anomalies of [
      [{ id: 'heavy', ...ring, pos: [0, 0, 0] }, { id: 'light', ...tess, pos: [300, 0, 0], vel: [0, 0, 8] }],
      [{ id: 'heavy', ...ring, pos: [0, 0, 0] }, { id: 'light', ...tess, pos: [200, 0, 0], negative: true }],
    ] as Anomaly[][]) {
      const w = world(anomalies);
      const p = path('light', viewOf(w));
      expect(p.kind).toBe('coast');
      expect(p.points).toHaveLength(181);
      expect(p.unweighed).toEqual([]);
      expect(strays(w, 'light', p)).toBeLessThan(1);
    }
  });

  it('meets the rim only where it was sounded: out through it, turned back by it, or far out unsounded', () => {
    const out = world([{ id: 'light', ...tess, pos: [3000, 0, 0], vel: [50, 0, 0] }]);
    const left = path('light', viewOf(out, [sounded([1, 0, 0])]));
    expect(left.notes[0]).toMatch(/it leaves the galaxy for good/);
    expect(strays(out, 'light', left)).toBeLessThan(1);
    expect(out.anomaly('light')!.left).toBe(true);
    const back = world([{ id: 'light', ...tess, pos: [3300, 0, 0], vel: [30, 0, 0] }]);
    const turned = path('light', viewOf(back, [sounded([1, 0, 0])]));
    expect(turned.notes[0]).toMatch(/The rim turns it back/);
    expect(strays(back, 'light', turned)).toBeLessThan(1);
    // Unsounded, the rim isn't in it, and it says so: the line runs straight on.
    const blind = path('light', viewOf(world([{ id: 'light', ...tess, pos: [3000, 0, 0], vel: [50, 0, 0] }])));
    expect(blind.notes.join(' ')).toMatch(/far out where the rim hasn’t been sounded/);
    expect(blind.notes.join(' ')).not.toMatch(/leaves the galaxy/);
    expect(Math.hypot(...blind.points[180])).toBeGreaterThan(9000);
    // A sounding the other way doesn't count.
    expect(path('light', viewOf(world([{ id: 'light', ...tess, pos: [3000, 0, 0], vel: [50, 0, 0] }]), [sounded([0, 1, 0])])).notes.join(' ')).toMatch(/hasn’t been sounded/);
  });

  it('names a sighting near the way it hasn’t weighed, and that sighting’s true weight changes nothing in it', () => {
    const anomalies: Anomaly[] = [{ id: 'heavy', ...ring, pos: [0, 0, 0] }, { id: 'light', ...tess, pos: [300, 0, 0], vel: [0, 0, 8] }];
    const w = world(anomalies, ['heavy']);
    const p = path('light', viewOf(w));
    const heavy = w.anomaly('heavy')!;
    expect(p.unweighed).toEqual([heavy.designation]);
    expect(p.notes.join(' ')).toContain(`Not weighed, so their pull is left out: ${heavy.designation}.`);
    // Left out, the heavy flow's pull isn't in it: the light one runs straight on, which the sim doesn't.
    expect(strays(world(anomalies, ['heavy']), 'light', p)).toBeGreaterThan(50);
    // Its hidden weight, changed: the same view, the same path.
    heavy.mass *= 3;
    expect(path('light', viewOf(w))).toEqual(p);
  });

  it('shows a riding pair its course, says where a crossing goes, and a ship under orders has none', () => {
    const galaxies: GalaxyInfo[] = [
      { id: 'one', name: 'One', at: [0, 0, 0], layout: { radius: 1400, landmarks: [] } },
      { id: 'two', name: 'Two · Far', at: [37000, 0, 0], layout: { radius: 1400, landmarks: [] } },
    ];
    const an = { id: 'an', designation: 'Anomaly α', pos: [0, 0, 0], vel: [10, 0, 0], radius: 24, state: 'detected', evidence: { mass: { value: -400 } } } as unknown as AnomalyView;
    const ms = (order: Partial<UnitView['order']>) => ({ id: 'ms-1', kind: 'mothership', name: 'Mothership', pos: [-60, 0, 0], vel: [10, 0, 0], order: { type: 'ride', phase: 'riding', anomalyId: 'an', progress: 0, ...order } }) as unknown as UnitView;
    const v = (u: UnitView, rimSoundings: RimSounding[] = []): PathView => ({ units: [u], anomalies: [an], rimSoundings, G: 1, c: 100, radius: 1400, here: galaxies[0], galaxies });
    const within = path('ms-1', v(ms({ target: [2000, 0, 0] })));
    expect(within.kind).toBe('ride');
    expect(within.id).toBe('an');
    expect(within.points[0]).toEqual([0, 0, 0]);
    expect(within.points[within.points.length - 1]).toEqual([2000, 0, 0]);
    expect(within.notes).toEqual(['Mothership rides Anomaly α to the point chosen, and the pair comes to rest there.']);
    // The sighting asked for gives its pair's course too.
    expect(path('an', v(ms({ target: [2000, 0, 0] }))).points).toEqual(within.points);
    expect(path('ms-1', v(ms({ target: [40000, 0, 0], goal: { galaxy: 'two', target: [0, 0, 0] } }))).notes[0]).toBe('Mothership rides Anomaly α across the gap to Two · Far, and comes to rest at the point chosen there.');
    expect(path('ms-1', v(ms({ target: [-15000, 0, 0] }), [sounded([-1, 0, 0])])).notes[0]).toMatch(/on a line that reaches no galaxy/);
    expect(path('ms-1', v(ms({ target: [15000, 0, 0] }), [sounded([1, 0, 0])])).notes[0]).toMatch(/on a line that reaches Two · Far/);
    expect(path('ms-1', v(ms({ target: [-15000, 0, 0] }))).notes[0]).toMatch(/far out where the rim hasn’t been sounded/);
    expect(pathAhead('ms-1', v(ms({ type: 'move', phase: 'travel', target: [100, 0, 0] })))).toMatch(/goes where its orders take it/);
    // Towed: where the Anchor takes it.
    const anchor = { id: 'anc-1', kind: 'anchor', name: 'Anchor', pos: [30, 0, 0], vel: [0, 0, 0], order: { type: 'tow', phase: 'holding', anomalyId: 'an', target: [500, 0, 0], progress: 1, holds: { time: false, place: true } } } as unknown as UnitView;
    const towed = path('an', { ...v(anchor) });
    expect(towed.kind).toBe('held');
    expect(towed.points).toEqual([[0, 0, 0], [500, 0, 0]]);
  });

  it('the client works it out from its own galaxy’s view, with the laws its layout states', () => {
    const w = world([{ id: 'heavy', ...ring, pos: [0, 0, 0] }, { id: 'light', ...tess, pos: [300, 0, 0], vel: [0, 0, 8] }]);
    const s = buildSnapshot(w, 1);
    const store = new ClientStore();
    const layout = { radius: w.sector.radius, lightSpeed: 100, gravity: 1, landmarks: [] };
    store.apply({ kind: 'welcome', rulesVersion: 51, protocolVersion: 1, sectorId: 'p', sectorName: 'P', tickHz: 10, layout, fieldGuide: { pages: [] } as never, galaxies: [{ id: 'p', name: 'P', at: [0, 0, 0], layout }] });
    // Something of another galaxy's, in its own frame, must not pull it.
    const far = { ...s.anomalies[0], id: 'g2-x', galaxy: 'q' };
    store.apply({ kind: 'snapshot', snapshot: { ...s, units: s.units.map((u) => ({ ...u, galaxy: 'p' })), anomalies: [...s.anomalies.map((a) => ({ ...a, galaxy: 'p' })), far] } as Snapshot });
    const p = pathAheadFor(store, 'light');
    if (typeof p === 'string') throw new Error(p);
    expect(p).toEqual(path('light', viewOf(w)));
    expect(pathAheadFor(store, 'nobody')).toBe('not one of your ships or sightings');
  });
});

// Build order step 11g: the path ahead for anything drifting, and ships' loads in it.
describe('the path ahead of what drifts (step 11g)', () => {
  /** A world with these sightings (weighed unless named) and these ships, the economy on. */
  function fleetWorld(anomalies: Anomaly[], units: Parameters<typeof scenarioSector>[0]['units'], unweighed: string[] = []): World {
    const w = new World({ ...scenarioSector({ name: 'p', laws, edge: 3500, economy: true, anomalies, units }), rim: { thin: false } });
    w.step();
    for (const a of w.anomalies) {
      a.life = a.lifeMax = Infinity;
      if (!unweighed.includes(a.def.id)) a.evidence = { ...a.evidence, mass: { value: a.mass, sigma: 1, orbits: 1, observationId: 'o', confidence: 1, grade: 'good', reasons: [] } };
    }
    return w;
  }
  /** The farthest the sim's ship strays from its path, a point a second. */
  function shipStrays(w: World, id: string, p: PathAhead): number {
    let worst = 0;
    for (let i = 1; i < p.points.length; i++) {
      for (let k = 0; k < 10; k++) w.step();
      const u = w.unit(id)!;
      worst = Math.max(worst, Math.hypot(...u.pos.map((x, j) => x - p.points[i][j])));
    }
    return worst;
  }

  it('a structure in place drifts as the sim moves it, says so, and names a sighting near its way it hasn’t weighed', () => {
    const w = fleetWorld(
      [{ id: 'heavy', ...ring, pos: [0, 0, 0] }, { id: 'near', ...tess, pos: [800, 0, 400] }],
      [{ id: 'lb-1', kind: 'listening_buoy', pos: [800, 0, 0], vel: [0, 0, 2], placed: true }],
      ['near'],
    );
    const p = path('lb-1', viewOf(w));
    expect(p.kind).toBe('coast');
    expect(p.id).toBe('lb-1');
    expect(p.points).toHaveLength(181);
    expect(p.notes[0]).toBe('Listening Buoy is in place, its engines off for good: it drifts.');
    expect(p.unweighed).toEqual([w.anomaly('near')!.designation]);
    expect(p.notes).toContain(`Not weighed, so their pull is left out: ${w.anomaly('near')!.designation}.`);
    // The heavy flow pulls it in, off the straight line it coasts on.
    const fell = Math.hypot(...p.points[180].map((x, j) => x - [800, 0, 360][j]));
    expect(fell).toBeGreaterThan(50);
    // It drifts toward the unweighed one, whose pull the line leaves out; weighed, the line agrees with the sim.
    const near = w.anomaly('near')!;
    near.evidence = { ...near.evidence, mass: { value: near.mass, sigma: 1, orbits: 1, observationId: 'o', confidence: 1, grade: 'good', reasons: [] } };
    expect(shipStrays(w, 'lb-1', path('lb-1', viewOf(w)))).toBeLessThan(1);
  });

  it('a ship under its own orders, or docked, has none', () => {
    const w = fleetWorld([{ id: 'heavy', ...ring, pos: [0, 0, 0] }], [
      { id: 'ms-1', kind: 'mothership', pos: [-600, 0, 0] },
      { id: 'gm-1', kind: 'gravimeter', pos: [-500, 0, 0] },
    ]);
    w.submit({ type: 'dock', unitIds: ['gm-1'], mothershipId: 'ms-1' });
    for (let i = 0; i < 1200 && !w.unit('gm-1')!.dockedIn; i++) w.step();
    expect(pathAhead('ms-1', viewOf(w))).toMatch(/goes where its orders take it/);
    expect(pathAhead('gm-1', viewOf(w))).toMatch(/is docked: it goes where its Mothership goes/);
  });

  it('counts what a ship carries: a sighting coasting past a Mothership with a full store agrees with the sim', () => {
    const w = fleetWorld(
      [{ id: 'light', ...tess, pos: [260, 0, 0], vel: [0, 0, 3] }],
      [{ id: 'ms-1', kind: 'mothership', pos: [0, 0, 0], stores: { spin: 2_000, rhythm: 2_000, heat: 3_000_000 } }],
    );
    // A full store weighs 300.4 on its hull's 1,500: left out, the line would stray by tens of units.
    expect(w.massOf(w.unit('ms-1')!)).toBeGreaterThan(1_800);
    const p = path('light', viewOf(w));
    expect(strays(w, 'light', p)).toBeLessThan(1);
  });
});
