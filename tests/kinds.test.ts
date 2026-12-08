// The kinds of ship and structure (build order step 11c, Part 1; design/GAME_01_FRAMEWORK_PLAN.md): one
// definition each, the values moved from the tables they were spread over unchanged, every order through
// its kind's gate in the words it always had, and structures as a category: flown one way, then in place
// with their engines off for good, drifting under gravity, taking only their own orders.

import { describe, expect, it } from 'vitest';
import { SECTOR_01 } from '../src/content/sector01';
import type { Command, UnitKind } from '../src/shared/protocol';
import type { Scenario } from '../src/shared/lab';
import { KINDS, KIND_LIST, buildCost, takerOf, takes, type KindDef, type KindOrder } from '../src/sim/kinds';
import { len3 } from '../src/sim/math/vec';
import { scenarioFromWorld, scenarioSector, scenarioUniverse } from '../src/sim/scenario';
import { freezeUniverse, thawUniverse } from '../src/sim/snapshot';
import { UNIT_STATS } from '../src/sim/units';
import { buildSnapshot } from '../src/sim/visibility';
import { World } from '../src/sim/world';

const err = (r: { ok: boolean; error?: string }) => (r.ok ? null : r.error);

describe('the kinds', () => {
  it('hold what the old tables held: names, roles, the Ships page order, charges and stores', () => {
    expect(KIND_LIST).toEqual(['witness_frame', 'parallax_scout', 'flow_probe', 'anchor', 'tender', 'gravimeter', 'miner', 'mothership', 'research_station', 'listening_buoy']);
    expect(KIND_LIST.map((k) => KINDS[k].name)).toEqual(['Witness Frame', 'Parallax Scout', 'Flow Probe', 'Anchor', 'Tender', 'Gravimeter', 'Miner', 'Mothership', 'Research Station', 'Listening Buoy']);
    expect(KIND_LIST.map((k) => KINDS[k].role)).toEqual(['Spatial Analyzer', 'Parallax projection', 'Dynamics probe', 'Stabilizer', 'Power tender', 'Weighing', 'Miner', 'Home', 'Research', 'Listening']);
    expect(KIND_LIST.filter((k) => KINDS[k].charge).map((k) => [k, KINDS[k].charge])).toEqual([
      ['anchor', { form: 'rhythm', full: 600, seconds: 240 }],
      ['tender', { form: 'rhythm', full: 300, seconds: 240 }],
      ['mothership', { form: 'spin', full: 3_000, seconds: 240 }],
      ['research_station', { form: 'rhythm', full: 4_000, seconds: 240 }],
    ]);
    expect(KIND_LIST.filter((k) => KINDS[k].carry).map((k) => [k, KINDS[k].carry])).toEqual([['tender', 300_000], ['miner', 200_000]]);
    expect(KIND_LIST.filter((k) => KINDS[k].home)).toEqual(['mothership']);
    // The first structure (build order step 11c, Part 3).
    expect(KIND_LIST.filter((k) => KINDS[k].category === 'structure')).toEqual(['research_station', 'listening_buoy']);
    for (const k of KIND_LIST) expect(UNIT_STATS[k]).toBe(KINDS[k].stats);
  });

  it('each order of its own has one kind that takes it', () => {
    const own = KIND_LIST.flatMap((k) => KINDS[k].orders);
    expect(new Set(own).size).toBe(own.length);
    expect(takerOf('weigh')).toBe('gravimeter');
    expect(takerOf('transfer')).toBe('tender');
  });

  it('a build costs its weight × c² in heat; the Mothership is not built', () => {
    expect(buildCost('miner', 100)).toBe(400_000);
    expect(buildCost('anchor', 100)).toBe(2_500_000);
    expect(buildCost('miner', Infinity)).toBe(0);
    expect(KIND_LIST.filter((k) => !KINDS[k].buildable)).toEqual(['mothership']);
  });
});

describe('every order through its kind', () => {
  it("refuses a kind's own order from every other kind, in the words it always had", () => {
    const w = new World(SECTOR_01);
    w.step();
    const orders: Record<KindOrder, (id: string) => Command> = {
      scan: (id) => ({ type: 'scan', unitId: id, anomalyId: 'x' }),
      projectionScan: (id) => ({ type: 'projectionScan', unitIds: [id, id === 'ps-2' ? 'ps-1' : 'ps-2'], anomalyId: 'x' }),
      probe: (id) => ({ type: 'probe', unitId: id, anomalyId: 'x' }),
      stabilize: (id) => ({ type: 'stabilize', unitId: id, anomalyId: 'x' }),
      setAnchor: (id) => ({ type: 'setAnchor', unitId: id, time: true, place: false }),
      tow: (id) => ({ type: 'tow', unitId: id, anomalyId: 'x', target: [1, 2, 3] }),
      weigh: (id) => ({ type: 'weigh', unitId: id, anomalyId: 'x' }),
      sense: (id) => ({ type: 'sense', unitId: id }),
      soundRim: (id) => ({ type: 'soundRim', unitId: id }),
      beam: (id) => ({ type: 'beam', unitId: id, mode: 'off' }),
      transfer: (id) => ({ type: 'transfer', unitId: id, targetId: 'wf-1' }),
      mine: (id) => ({ type: 'mine', unitId: id, anomalyId: 'x' }),
      ride: (id) => ({ type: 'ride', unitId: id, anomalyId: 'x', target: [1, 2, 3] }),
      stopRide: (id) => ({ type: 'stopRide', unitId: id }),
      convert: (id) => ({ type: 'convert', unitId: id, from: 'heat', to: 'spin', amount: 1 }),
      build: (id) => ({ type: 'build', unitId: id, kind: 'gravimeter' }),
      ballast: (id) => ({ type: 'ballast', unitId: id, amount: 1 }),
      cancelBuild: (id) => ({ type: 'cancelBuild', unitId: id }),
      research: (id) => ({ type: 'research', unitId: id, upgrade: 'fleet' }),
      cancelResearch: (id) => ({ type: 'cancelResearch', unitId: id }),
    };
    for (const u of w.units) {
      for (const [order, make] of Object.entries(orders) as [KindOrder, (id: string) => Command][]) {
        const e = err(w.submit(make(u.id))) ?? '';
        const taker = KINDS[takerOf(order)!].name.toLowerCase();
        if (KINDS[u.kind].orders.includes(order)) expect(e, `${u.kind} ${order}`).not.toMatch(/cannot do that/);
        else expect(e, `${u.kind} ${order}`).toBe(`${u.name} cannot do that (needs a${/^[aeiou]/.test(taker) ? 'n' : ''} ${taker})`);
      }
    }
    expect(err(w.submit({ type: 'dock', unitIds: ['ms-1'], mothershipId: 'ms-1' }))).toBe("Mothership can't dock: it is the home the others dock in");
    expect(err(w.submit({ type: 'dock', unitIds: ['ps-1'], mothershipId: 'tnd-1' }))).toBe('Tender cannot do that (needs a mothership)');
  });
});

// A structure, for these tests only: the Gravimeter marked one while each runs. No structure kind
// exists yet; the research structure (11c Part 3) is the first.
function asStructure<T>(run: () => T): T {
  const real: KindDef = KINDS.gravimeter;
  KINDS.gravimeter = { ...real, category: 'structure' };
  try {
    return run();
  } finally {
    KINDS.gravimeter = real;
  }
}
/** The stand-in 60 out from the Mothership, whose pull (1,500 of weight) it feels. */
const scene = (placed: boolean): Scenario => ({
  name: 'structure',
  laws: { G: 1, massScale: 0.15, c: 100 },
  radius: 20_000,
  anomalies: [],
  units: [
    { id: 'gm-1', kind: 'gravimeter', pos: [60, 0, 0], ...(placed ? { placed: true } : {}) },
    { id: 'ms-1', kind: 'mothership', pos: [0, 0, 0] },
  ],
});
const run = (w: World, ticks: number) => {
  for (let i = 0; i < ticks; i++) w.step();
};

describe('structures', () => {
  it('flown one way: undock, move and stop only; there, in place for good, and then only its own orders', () =>
    asStructure(() => {
      const w = new World(scenarioSector(scene(false)));
      const gm = w.unit('gm-1')!;
      expect(takes(gm, 'move')).toBe(true);
      gm.dockedIn = 'ms-1';
      w.step();
      expect(w.submit({ type: 'undock', unitIds: ['gm-1'] }).ok).toBe(true);
      w.step();
      expect(err(w.submit({ type: 'follow', unitIds: ['gm-1'], targetId: 'ms-1' }))).toBe("Gravimeter is a structure: it doesn't follow or dock");
      expect(err(w.submit({ type: 'dock', unitIds: ['gm-1'], mothershipId: 'ms-1' }))).toBe("Gravimeter is a structure: it doesn't follow or dock");
      expect(w.submit({ type: 'stop', unitIds: ['gm-1'] }).ok).toBe(true);
      expect(w.submit({ type: 'move', unitIds: ['gm-1'], target: [0, 0, 120] }).ok).toBe(true);
      run(w, 600);
      expect(gm.placed).toBe(true);
      expect(w.events.filter((e) => /^Gravimeter is in place: its engines are off for good/.test(e.text))).toHaveLength(1);
      expect(err(w.submit({ type: 'move', unitIds: ['gm-1'], target: [0, 0, 0] }))).toBe("Gravimeter is in place: a structure's engines are off for good");
      expect(err(w.submit({ type: 'stop', unitIds: ['gm-1'] }))).toBe("Gravimeter is in place: a structure's engines are off for good");
      // Its own orders it still takes.
      expect(w.submit({ type: 'sense', unitId: 'gm-1' }).ok).toBe(true);
      // Following a structure is another ship's business, and allowed.
      expect(w.submit({ type: 'stop', unitIds: ['ms-1'] }).ok).toBe(true);
    }));

  it('in place and idle, it coasts under gravity, where a unit brakes and holds', () => {
    const fall = asStructure(() => {
      const w = new World(scenarioSector(scene(true)));
      expect(w.unit('gm-1')!.placed).toBe(true);
      run(w, 50);
      return { speed: len3(w.unit('gm-1')!.vel), strain: w.unit('gm-1')!.strain };
    });
    // The Mothership's pull 60 out: 1,500 / 60² ≈ 0.42 u/s², so about 2.1 u/s after 5 s.
    expect(fall.speed).toBeGreaterThan(1.9);
    expect(fall.speed).toBeLessThan(2.3);
    expect(fall.strain).toBe(0);
    // The same ship as a unit holds where it is (and a unit is never set down in place).
    const w = new World(scenarioSector(scene(true)));
    expect(w.unit('gm-1')!.placed).toBeUndefined();
    run(w, 50);
    expect(len3(w.unit('gm-1')!.vel)).toBeLessThan(0.3);
  });

  it('in place shows in its view, and survives a scenario and a save', () =>
    asStructure(() => {
      const u = scenarioUniverse(scene(true));
      run(u.home, 3);
      expect(buildSnapshot(u.home, 1).units.find((x) => x.id === 'gm-1')!.placed).toBe(true);
      expect(scenarioFromWorld(u.home).units.find((x) => x.id === 'gm-1')!.placed).toBe(true);
      expect(thawUniverse(freezeUniverse(u)).home.unit('gm-1')!.placed).toBe(true);
    }));

  it("today's ships are all units: none is ever in place", () => {
    const w = new World(SECTOR_01);
    run(w, 5);
    expect(buildSnapshot(w, 1).units.some((x) => 'placed' in x)).toBe(false);
    const kinds: UnitKind[] = w.units.map((u) => u.kind);
    expect(kinds.every((k) => takes({ kind: k }, 'move'))).toBe(true);
  });
});
