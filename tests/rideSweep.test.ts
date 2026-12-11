// The ride checks its stop as it slows (step 11's playtest, Part 3). A slice of the ride sweep (npm run
// sweep -- ride): across weights and ballasts, a ride the order doesn't warn of comes to rest within 1% of
// the way or 50 units of its point, its partner nearly still, the pair never parting; one it can't bring
// to rest is refused. Then a move during a ride, warned, and the path ahead of a ship with no orders.

import { describe, expect, it } from 'vitest';
import { nearEnough, rideCase } from '../scripts/rideCase';
import { passes } from '../scripts/rideSweep';
import type { UnitView } from '../src/shared/protocol';
import { pathAhead, type PathView } from '../src/sim/pathAhead';
import { scenarioSector } from '../src/sim/scenario';
import { World } from '../src/sim/world';

describe('the ride comes to rest at its point, at any weight', () => {
  it('the playtest’s rides: matched weights beside a heavy Mothership, and a light partner beside it', () => {
    // Finding 7: matched weights stopped 770 short of a point 2,500 off, and the partner coasted on.
    const matched = rideCase(3900, 2260, 2500);
    expect(matched.parted).toBe(false);
    expect(Math.abs(matched.rest)).toBeLessThan(100);
    expect(matched.drift).toBeLessThan(1);
    // Finding 8: a light partner fell onto a heavy Mothership, and the pair ran off at 51 u/s.
    const light = rideCase(600, 2260, 2500);
    expect(light.parted).toBe(false);
    expect(light.top).toBeLessThan(60);
    expect(Math.abs(light.rest)).toBeLessThan(100);
  });

  it('unwarned rides come to rest within the margin; warned ones hold together; the impossible is refused', () => {
    for (const [w, b, d] of [
      [600, 0, 1000],
      [1500, 0, 8000],
      [3900, 1000, 2500],
      [8000, 0, 2500],
      [3900, 1000, 1000],
      [8000, 1000, 2500],
    ] as const) {
      const c = rideCase(w, b, d);
      expect(passes(c), `−${w}, ${b} ballast, ${d}: ${JSON.stringify(c)}`).toBe(true);
      if (!c.refused && !c.warned) expect(nearEnough(c)).toBe(true);
      if (!c.refused) expect(c.drift).toBeLessThan(1);
    }
    const never = rideCase(8000, 2260, 2500);
    expect(never.refused).toMatch(/couldn't hold the gap going round it to slow the pair .*: the pair could never be brought to rest$/);
  });

  it('a long ride says what it will spend, never far short of it', () => {
    for (const [w, b, d] of [
      [1500, 0, 8000],
      [3900, 1000, 8000],
    ] as const) {
      const c = rideCase(w, b, d);
      expect(c.said, JSON.stringify(c)).toBeGreaterThanOrEqual(c.spent - 2);
    }
  });
});

describe('a move during a ride', () => {
  it('is warned: it ends the ride, and the partner flies on at speed', () => {
    const laws = { G: 1, massScale: 0.15, c: 100 };
    const tess = { generator: 'mirrorShape', params: { mirrors: 4, m1: 4, m2: 3, m3: 3, off: 1, omega1: 0.27, omega2: 0.19 }, radius: 24 };
    const w = new World(scenarioSector({ name: 'ride', laws, edge: 1e6, anomalies: [{ id: 'an', ...tess, pos: [0, 0, 0], negative: true }], units: [{ id: 'ms-1', kind: 'mothership', pos: [-150, 0, 40] }] }));
    w.step();
    const an = w.anomaly('an')!;
    an.evidence = { ...an.evidence, mass: { value: an.mass, sigma: 5, orbits: 0, observationId: 'o', confidence: 1, grade: 'good', reasons: [] } };
    w.submit({ type: 'ride', unitId: 'ms-1', anomalyId: 'an', target: [20000, 0, 0] });
    for (let t = 0; t < 3000; t++) {
      w.step();
      const o = w.unit('ms-1')!.order;
      if (o?.type === 'ride' && o.phase === 'riding' && Math.hypot(...an.vel) > 15) break;
    }
    const r = w.submit({ type: 'move', unitIds: ['ms-1'], target: [0, 1000, 0] });
    expect(r).toMatchObject({ ok: true, note: expect.stringMatching(/^Mothership is riding Anomaly α: a move ends the ride, and Anomaly α flies on at about \d+ u\/s, falling toward Mothership as it passes, perhaps close\. Stop the ride instead to bring the pair to rest\.$/) });
    // An idle ship's move says nothing of rides.
    expect(w.submit({ type: 'move', unitIds: ['ms-1'], target: [0, 1000, 0] })).toMatchObject({ ok: true });
  });
});

describe('the path ahead of a ship with no orders', () => {
  const ship = (vel: [number, number, number], ballast = 0): UnitView => ({ id: 'ms-1', kind: 'mothership', name: 'Mothership', pos: [0, 0, 0], vel, order: null, ballast }) as unknown as UnitView;
  const view = (u: UnitView): PathView => ({ units: [u], anomalies: [], rimSoundings: [], G: 1, c: 100, radius: 3500 });

  it('says how far it goes braking when its engines can’t stop it soon', () => {
    // Weighed down by ballast, its engines weak: from 30 u/s it brakes a long way (the playtest's finding 8).
    const p = pathAhead('ms-1', view(ship([30, 0, 0], 2260)));
    expect(p).toMatchObject({ kind: 'coast', notes: [expect.stringMatching(/^Mothership has no orders: it brakes as hard as its engines can, and comes to rest about \d+ units on, the pulls you know of counted\.$/)] });
    // Slow, it holds where it is, as its engines keep it.
    expect(pathAhead('ms-1', view(ship([1, 0, 0])))).toMatch(/its engines keep it on its way/);
  });
});
