// Energy, the currency (build order step 11a; design/GAME_01_ENERGY_PLAN.md): a Mothership's store in
// three forms, its reactor's heat, the fleet's charges drawn from it (the Anchor's and the Tender's
// only while docked), converting at a loss, the store's weight, and research points from
// confirmations. A world without an economy refills its charges on its own, as before.

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SECTOR_01, sectorById } from '../src/content/sector01';
import type { Stores } from '../src/shared/protocol';
import { ENERGY, convertResult, researchFor, storeWeight } from '../src/sim/economy';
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
    expect(s.economy).toEqual({ research: 0 });
    // Nothing else carries one.
    expect(s.units.filter((u) => u.stores).map((u) => u.id)).toEqual(['ms-1']);
  });

  it('the reactor makes 50 heat a second, up to the store’s limit', () => {
    const w = fleet();
    run(w, 10 * SECONDS);
    expect(ms(w).stores!.heat).toBeCloseTo(ENERGY.start.heat + 500, 6);
    ms(w).stores!.heat = ENERGY.capacity.heat - 100;
    run(w, 10 * SECONDS);
    expect(ms(w).stores!.heat).toBe(ENERGY.capacity.heat);
  });

  it('stored energy weighs E/c²: the starting stock adds 130; with no light speed, nothing', () => {
    const w = fleet();
    expect(w.massOf(ms(w))).toBeCloseTo(UNIT_STATS.mothership.mass + 130, 9);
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
    expect(before - ms(w).stores!.rhythm).toBeCloseTo(60_000 + 30_000, 3);
  });

  it('the Mothership’s ride charge refills from spin while it isn’t riding', () => {
    const w = fleet();
    ms(w).charge = 0;
    run(w, 240 * SECONDS + 1);
    expect(ms(w).charge).toBeCloseTo(1, 9);
    expect(ENERGY.start.spin - ms(w).stores!.spin).toBeCloseTo(300_000, 3);
  });

  it('refilling stops where the store runs dry', () => {
    const w = fleet({ start: { spin: 0, rhythm: 6_000, heat: 0 } });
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

describe('converting', () => {
  it('keeps what the table says: heat to rhythm 40%, at once, said in the note and the chronicle', () => {
    const w = fleet();
    const r = w.submit({ type: 'convert', unitId: 'ms-1', from: 'heat', to: 'rhythm', amount: 100_000 });
    expect(r.ok).toBe(true);
    expect(w.convertNote({ type: 'convert', unitId: 'ms-1', from: 'heat', to: 'rhythm', amount: 100_000 })).toBe('Mothership: 100,000 heat converted to 40,000 rhythm; 60,000 radiated away as waste heat.');
    w.step();
    expect(ms(w).stores!.rhythm).toBeCloseTo(ENERGY.start.rhythm + 40_000, 6);
    expect(ms(w).stores!.heat).toBeCloseTo(ENERGY.start.heat - 100_000 + ENERGY.reactor / SECONDS, 6);
    expect(w.events.at(-1)).toMatchObject({ type: 'converted', text: 'Mothership: 100,000 heat converted to 40,000 rhythm; 60,000 radiated away as waste heat.' });
    expect(convertResult(ENERGY.start, 'spin', 'rhythm', 1000).added).toBe(900);
    expect(convertResult(ENERGY.start, 'rhythm', 'heat', 1000).added).toBe(1000);
  });

  it('what comes out stops at the store’s limit, and the rest is lost', () => {
    const w = fleet({ start: { spin: 200_000, rhythm: ENERGY.capacity.rhythm - 10_000, heat: 0 } });
    expect(w.submit({ type: 'convert', unitId: 'ms-1', from: 'spin', to: 'rhythm', amount: 100_000 }).ok).toBe(true);
    w.step();
    expect(ms(w).stores!.rhythm).toBe(ENERGY.capacity.rhythm);
    expect(ms(w).stores!.spin).toBe(100_000);
    expect(w.events.at(-1)!.text).toMatch(/the rhythm store being full/);
  });

  it('refuses one form to itself, nothing, more than it holds, an unknown form, a ship that isn’t a Mothership, and a world with no economy', () => {
    const w = fleet();
    const err = (c: object) => {
      const r = w.submit({ type: 'convert', unitId: 'ms-1', from: 'heat', to: 'rhythm', amount: 1000, ...c } as never);
      return r.ok ? null : r.error;
    };
    expect(err({ to: 'heat' })).toMatch(/one form to another/);
    expect(err({ amount: 0 })).toMatch(/above 0/);
    expect(err({ amount: 10_000_000 })).toMatch(/holds only/);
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
    expect(buildSnapshot(world, 1).economy).toEqual({ research: 110 });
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
