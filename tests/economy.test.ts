// Energy, the currency (build order step 11a; design/GAME_01_ENERGY_PLAN.md): a Mothership's store in
// three forms, its reactor's heat, the fleet's charges drawn from it (the Anchor's and the Tender's
// only while docked), converting at a loss, the store's weight, and research points from
// confirmations. A world without an economy refills its charges on its own, as before.

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SECTOR_01, sectorById } from '../src/content/sector01';
import type { Stores } from '../src/shared/protocol';
import { ENERGY, convertResult, fmtKeep, researchFor, storeWeight } from '../src/sim/economy';
import { KINDS } from '../src/sim/kinds';
import { applyEdit } from '../src/sim/labView';
import { loadSnapshotSave, snapshotSave, takeSnapshot } from '../src/sim/saves';
import { scenarioFromWorld, scenarioSector } from '../src/sim/scenario';
import { runSession, universeFor, type SessionScript } from '../src/sim/session';
import { UNIT_STATS } from '../src/sim/units';
import { buildSnapshot } from '../src/sim/visibility';
import { World, type SectorDef } from '../src/sim/world';

const run = (w: World, ticks: number) => {
  for (let i = 0; i < ticks; i++) w.step();
};
const SECONDS = 10;

/** A Mothership, an Anchor and a Tender at rest, far apart, no sightings; the economy on unless `economy` is false. */
function fleet(opts: { economy?: boolean; start?: Stores } = {}): World {
  const sector: SectorDef = {
    id: 'economy-test', name: 'Economy test', seed: 'economy-test', radius: 1400, anomalies: [], landmarks: [],
    laws: { G: 1, massScale: 0.15, c: 100 },
    units: [
      { id: 'ms-1', kind: 'mothership', name: 'Mothership', pos: [0, 0, 0] },
      { id: 'anc-1', kind: 'anchor', name: 'Anchor', pos: [600, 0, 0] },
      { id: 'tnd-1', kind: 'tender', name: 'Tender', pos: [-600, 0, 0] },
    ],
    ...(opts.economy === false ? {} : { economy: { start: { ...(opts.start ?? ENERGY.start) } } }),
  };
  return new World(sector);
}
const ms = (w: World) => w.unit('ms-1')!;
const dockAt = (w: World, id: string) => (w.unit(id)!.dockedIn = 'ms-1');

describe('the store and the reactor', () => {
  it('a new game’s Mothership starts with the stock, and the view says so', () => {
    const w = new World(SECTOR_01);
    expect(w.player.economy).toBe(true);
    expect(ms(w).stores).toEqual(ENERGY.start);
    const s = buildSnapshot(w, 1);
    expect(s.units.find((u) => u.id === 'ms-1')!.stores).toEqual(ENERGY.start);
    expect(s.economy).toMatchObject({ research: 0, fleetLimit: 16, maximum: 3_000 });
    // The miner and the Tender carry one too, empty at first (build order step 11b); nothing else does.
    expect(s.units.filter((u) => u.stores).map((u) => u.id).sort()).toEqual(['mn-1', 'ms-1', 'tnd-1']);
    for (const id of ['mn-1', 'tnd-1']) expect(s.units.find((u) => u.id === id)!.stores).toEqual({ spin: 0, rhythm: 0, heat: 0 });
  });

  it('the reactor makes 50 heat a second, up to the store’s limit', () => {
    const w = fleet();
    run(w, 10 * SECONDS);
    expect(ms(w).stores!.heat).toBeCloseTo(ENERGY.start.heat + 500, 6);
    ms(w).stores!.heat = ENERGY.capacity.heat - 100;
    run(w, 10 * SECONDS);
    expect(ms(w).stores!.heat).toBe(ENERGY.capacity.heat);
  });

  it('stored energy weighs E/c²: the starting stock adds 50.08 and a full charge 0.03 (step 11f); with no light speed, nothing', () => {
    const w = fleet();
    expect(ms(w).charge).toBe(1);
    expect(w.massOf(ms(w))).toBeCloseTo(UNIT_STATS.mothership.mass + 50.08 + 0.03, 9);
    expect(storeWeight(ENERGY.start, Infinity)).toBe(0);
  });
});

describe('charges drawn from the store', () => {
  it('the Anchor and the Tender refill only while docked, each its full charge of rhythm in 240 s', () => {
    const w = fleet();
    w.unit('anc-1')!.charge = 0;
    w.unit('tnd-1')!.charge = 0;
    run(w, 60 * SECONDS);
    expect(w.unit('anc-1')!.charge).toBe(0);
    expect(w.unit('tnd-1')!.charge).toBe(0);
    dockAt(w, 'anc-1');
    dockAt(w, 'tnd-1');
    const before = ms(w).stores!.rhythm;
    run(w, 240 * SECONDS + 1);
    expect(w.unit('anc-1')!.charge).toBeCloseTo(1, 9);
    expect(w.unit('tnd-1')!.charge).toBeCloseTo(1, 9);
    expect(before - ms(w).stores!.rhythm).toBeCloseTo(60 + 30, 6);
  });

  it('the Mothership’s ride charge refills from spin while it isn’t riding', () => {
    const w = fleet();
    ms(w).charge = 0;
    run(w, 240 * SECONDS + 1);
    expect(ms(w).charge).toBeCloseTo(1, 9);
    expect(ENERGY.start.spin - ms(w).stores!.spin).toBeCloseTo(300, 6);
  });

  it('refilling stops where the store runs dry', () => {
    const w = fleet({ start: { spin: 0, rhythm: 6, heat: 0 } });
    w.unit('anc-1')!.charge = 0;
    dockAt(w, 'anc-1');
    run(w, 240 * SECONDS);
    expect(w.unit('anc-1')!.charge).toBeCloseTo(0.1, 9);
    expect(ms(w).stores!.rhythm).toBe(0);
  });

  it('a world with no economy refills on its own, docked or not, as before', () => {
    const w = fleet({ economy: false });
    expect(w.player.economy).toBe(false);
    expect(ms(w).stores).toBeUndefined();
    w.unit('anc-1')!.charge = 0;
    run(w, 240 * SECONDS + 1);
    expect(w.unit('anc-1')!.charge).toBe(1);
  });
});

describe('the balance (step 11f): spin and rhythm come mainly from mining', () => {
  // Measured (design/done/GAME_01_11F_MEASUREMENTS.md, and 11d's): a mined shape gives a median 477 spin over its
  // life; one Miner working light sightings earns a median 4,600 spin and rhythm an hour (8 worlds).
  const SHAPE = 477, MINER_HOUR = 4_600;

  it('a mined shape buys more than a Mothership charge; an hour of converting gives under half a Miner hour', () => {
    expect(SHAPE).toBeGreaterThan(KINDS.mothership.charge!.full);
    expect(ENERGY.convertRate.heat * 3600 * ENERGY.keep.heat.spin).toBeLessThanOrEqual(MINER_HOUR / 2);
    expect(ENERGY.convertRate.heat * 3600 * ENERGY.keep.heat.rhythm).toBeLessThanOrEqual(MINER_HOUR / 2);
  });

  it('what a conversion keeps reads as the player reads it', () => {
    expect([fmtKeep(1), fmtKeep(0.9), fmtKeep(0.005)]).toEqual(['100%', '90%', '0.5%']);
  });
});

describe('converting', () => {
  it('takes time (no conversion is instant): heat to rhythm keeps 0.5%, 100 heat in a second, said as it starts and as it ends (step 11f)', () => {
    const w = fleet();
    const cmd = { type: 'convert', unitId: 'ms-1', from: 'heat', to: 'rhythm', amount: 10_000 } as const;
    expect(w.convertNote(cmd)).toBe('Mothership: converting 10,000 heat to rhythm, keeping 0.5%: about 1 min 40 s.');
    expect(w.submit(cmd).ok).toBe(true);
    w.step();
    // Under way: a tick in, a tick's worth gone in, and the view says so.
    expect(ms(w).stores!.rhythm).toBeCloseTo(ENERGY.start.rhythm + 10 * 0.005, 6);
    expect(buildSnapshot(w, 1).units.find((u) => u.id === 'ms-1')!.converting).toEqual({ from: 'heat', to: 'rhythm', left: 9_990, done: 10 });
    run(w, 100 * SECONDS);
    expect(ms(w).converting).toBeUndefined();
    expect(ms(w).stores!.rhythm).toBeCloseTo(ENERGY.start.rhythm + 50, 6);
    expect(ms(w).stores!.heat).toBeCloseTo(ENERGY.start.heat - 10_000 + 100.1 * ENERGY.reactor, 6);
    expect(w.events.filter((e) => e.type === 'converted').map((e) => e.text)).toEqual(['Mothership: converting 10,000 heat to rhythm, keeping 0.5%: about 1 min 40 s.', 'Mothership: 10,000 heat converted to 50 rhythm; 9,950 radiated away as waste heat.']);
    expect(convertResult(ENERGY.start, 'spin', 'rhythm', 1000).added).toBe(900);
    expect(convertResult(ENERGY.start, 'rhythm', 'heat', 1000).added).toBe(1000);
  });

  it('spin and rhythm go in 20 a second; it stops when the store it fills is full; a new one replaces one under way', () => {
    const w = fleet({ start: { spin: 2_000, rhythm: ENERGY.capacity.rhythm - 9, heat: 0 } });
    expect(w.submit({ type: 'convert', unitId: 'ms-1', from: 'spin', to: 'rhythm', amount: 100 }).ok).toBe(true);
    run(w, 10 * SECONDS);
    expect(ms(w).stores!.rhythm).toBeCloseTo(ENERGY.capacity.rhythm, 6);
    expect(ms(w).stores!.spin).toBeCloseTo(1_990, 6);
    expect(ms(w).converting).toBeUndefined();
    expect(w.events.at(-1)!.text).toMatch(/\(the rhythm store is full\)\.$/);
    expect(w.submit({ type: 'convert', unitId: 'ms-1', from: 'spin', to: 'heat', amount: 1_000 }).ok).toBe(true);
    run(w, 1 * SECONDS);
    expect(w.submit({ type: 'convert', unitId: 'ms-1', from: 'heat', to: 'spin', amount: 400 }).ok).toBe(true);
    run(w, 4 * SECONDS + 1);
    expect(w.events.filter((e) => e.type === 'converted').map((e) => e.text).slice(-3)).toEqual([
      'Mothership: 20 spin converted to 20 heat (replaced by a new one).',
      'Mothership: converting 400 heat to spin, keeping 0.5%: about 4 s.',
      'Mothership: 400 heat converted to 2 spin; 398 radiated away as waste heat.',
    ]);
  });

  it('refuses one form to itself, nothing, an unknown form, a ship that isn’t a Mothership, and a world with no economy; warns of more than it holds', () => {
    const w = fleet();
    const err = (c: object) => {
      const r = w.submit({ type: 'convert', unitId: 'ms-1', from: 'heat', to: 'rhythm', amount: 1000, ...c } as never);
      return r.ok ? null : r.error;
    };
    expect(err({ to: 'heat' })).toMatch(/one form to another/);
    expect(err({ amount: 0 })).toMatch(/above 0/);
    // More than it holds goes ahead (step 11e): it converts what there is.
    expect(fleet().submit({ type: 'convert', unitId: 'ms-1', from: 'spin', to: 'rhythm', amount: 10_000_000 })).toMatchObject({ ok: true, note: expect.stringMatching(/^Mothership's store holds only \d+ spin: it converts what there is, and stops when its spin runs out\.$/) });
    expect(err({ to: 'light' })).toMatch(/spin, rhythm or heat/);
    expect(err({ unitId: 'anc-1' })).toMatch(/cannot do that/);
    const none = fleet({ economy: false });
    const r = none.submit({ type: 'convert', unitId: 'ms-1', from: 'heat', to: 'rhythm', amount: 1000 });
    expect(r.ok ? null : r.error).toMatch(/no economy/);
  });
});

describe('research points', () => {
  const demo = JSON.parse(readFileSync('scripts/demo-session.json', 'utf8')) as SessionScript;

  it('a confirmation earns them once, from its own facts; a provisional verdict earns none', () => {
    const sector = { ...sectorById('fixture-01'), economy: { start: { ...ENERGY.start } } };
    const { world } = runSession(demo, sector);
    const [shape, flow] = world.discoveries;
    expect(shape.tier).toBe('confirmed');
    expect(shape.research).toEqual({ points: 110, why: `the first ${shape.name} confirmed (4 dimensions)` });
    expect(flow.tier).toBe('provisional');
    expect(flow.research).toBeUndefined();
    expect(world.player.research).toBe(110);
    expect(world.events.filter((e) => e.type === 'research').map((e) => e.text)).toEqual([`+110 research: the first ${shape.name} confirmed (4 dimensions).`]);
    run(world, 600);
    expect(world.player.research).toBe(110);
    expect(buildSnapshot(world, 1).economy).toMatchObject({ research: 110, fleetLimit: 16, maximum: 3_000 });
  });

  it('a later one of a kind earns 20, and each dimension past three 10 more', () => {
    expect(researchFor({ firstOfKind: false, name: 'tesseract', reveal: { generator: 'g', label: 'l', dimension: 4, params: {}, equation: '' } }).points).toBe(30);
    expect(researchFor({ firstOfKind: true, name: 'ring', reveal: { generator: 'g', label: 'l', dimension: 6, params: {}, equation: '' } }).points).toBe(130);
  });

  it('none in a world without an economy: the record stays as it was', () => {
    const { world } = runSession(demo);
    expect(world.discoveries[0].research).toBeUndefined();
    expect(world.player.research).toBe(0);
    expect(buildSnapshot(world, 1).economy).toBeUndefined();
  });
});

describe('kept, and the lab’s tool', () => {
  it('a snapshot save keeps the store, the economy and the points', () => {
    const u = universeFor(SECTOR_01, 'economy-save');
    u.home.player.research = 50;
    for (let i = 0; i < 30; i++) u.step();
    const back = loadSnapshotSave(snapshotSave(u, takeSnapshot(u)));
    expect(back.home.unit('ms-1')!.stores).toEqual(u.home.unit('ms-1')!.stores);
    expect(back.home.player.economy).toBe(true);
    expect(back.home.player.research).toBe(50);
  });

  it('the lab sets a Mothership’s store (within its limits) and the points, turning the economy on, and Undo keeps them', () => {
    const w = new World(scenarioSector({ name: 'lab-economy', laws: { G: 1, massScale: 0.15, c: 100 }, anomalies: [], units: [{ id: 'ms-1', kind: 'mothership', pos: [0, 0, 0] }, { id: 'anc-1', kind: 'anchor', pos: [300, 0, 0] }] }));
    expect(w.player.economy).toBe(false);
    expect(applyEdit(w, { kind: 'stores', unitId: 'anc-1', stores: { spin: 1, rhythm: 1, heat: 1 } })).toMatch(/not a Mothership/);
    expect(applyEdit(w, { kind: 'stores', unitId: 'ms-1', stores: { spin: -1, rhythm: 1, heat: 1 } })).toMatch(/0 or more/);
    expect(applyEdit(w, { kind: 'stores', unitId: 'ms-1', stores: { spin: 5_000_000, rhythm: 1000, heat: 2000 } })).toBeNull();
    expect(applyEdit(w, { kind: 'research', points: 70 })).toBeNull();
    expect(w.player.economy).toBe(true);
    expect(ms(w).stores).toEqual({ spin: ENERGY.capacity.spin, rhythm: 1000, heat: 2000 });
    const again = new World(scenarioSector(JSON.parse(JSON.stringify(scenarioFromWorld(w)))));
    expect(again.player.economy).toBe(true);
    expect(again.player.research).toBe(70);
    expect(ms(again).stores).toEqual(ms(w).stores);
    // A Mothership placed without a store in a world with an economy starts empty.
    expect(again.unit('anc-1')!.stores).toBeUndefined();
  });
});
