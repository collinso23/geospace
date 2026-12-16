// Upgrades (build order step 11h; design/done/GAME_01_11H_UPGRADES_PLAN.md): the Miner's and the Tender's stores,
// with engines to match (full, a ship keeps the push it had), and the Anchor's bigger charge, whose holds
// and tows spend the standard charge's amounts and so last longer. Researched at the flat step.

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SECTOR_01 } from '../src/content/sector01';
import type { Scenario } from '../src/shared/lab';
import { KINDS, fullEngines } from '../src/sim/kinds';
import { loadSnapshotSave, snapshotSave, takeSnapshot } from '../src/sim/saves';
import { scenarioSector } from '../src/sim/scenario';
import { universeFor } from '../src/sim/session';
import { ownEngines } from '../src/sim/units';
import { buildSnapshot } from '../src/sim/visibility';
import { World } from '../src/sim/world';

const scenario = (name: string) => JSON.parse(readFileSync(`lab/scenarios/${name}.json`, 'utf8')) as Scenario;
const run = (w: World, ticks: number) => {
  for (let i = 0; i < ticks; i++) w.step();
};
const said = (w: World, re: RegExp) => w.events.filter((e) => re.test(e.text)).map((e) => e.text);
const noteOf = (r: { ok: boolean; note?: string }) => (r.ok ? (r.note ?? null) : null);

describe('the three upgrades', () => {
  it('are in the view at the flat step, and need no kind found first', () => {
    const w = new World(scenarioSector(scenario('research')));
    w.step();
    const ups = Object.fromEntries(buildSnapshot(w, 1).economy!.upgrades.map((u) => [u.id, u]));
    expect(ups.minerStore).toMatchObject({ label: 'Miner’s storage capacity', level: 0, levels: 2, now: 200_000, next: { points: 100, rhythm: 100, seconds: 60, value: 300_000 } });
    expect(ups.tenderStore).toMatchObject({ level: 0, levels: 2, now: 300_000, next: { value: 450_000 } });
    expect(ups.anchorCharge).toMatchObject({ level: 0, levels: 2, now: 60, next: { value: 120 } });
  });

  it('researched at the station, the Miner’s store holds 300,000, and then 400,000', () => {
    const w = new World(scenarioSector(scenario('research')));
    w.step();
    expect(w.submit({ type: 'research', unitId: 'rs-1', upgrade: 'minerStore' }).ok).toBe(true);
    run(w, 610);
    expect(said(w, /^Research Station finished Miner’s storage capacity 1: every Miner's store holds 300,000, with engines to move its weight.$/)).toHaveLength(1);
    expect([w.player.carry.miner, w.carryOf({ kind: 'miner' })]).toEqual([300_000, 300_000]);
    const next = buildSnapshot(w, 1).economy!.upgrades.find((u) => u.id === 'minerStore')!;
    expect(next).toMatchObject({ level: 1, now: 300_000, next: { points: 200, rhythm: 200, seconds: 120, value: 400_000 } });
  });
});

describe('a bigger store, with engines to match', () => {
  it('a full Miner keeps the push it had, so it works where it did; empty, it is quicker; its card says the new limit', () => {
    for (const carry of [300_000, 400_000]) {
      expect(fullEngines('miner', 100, carry)).toBeCloseTo(fullEngines('miner', 100), 9);
      const w = new World(scenarioSector(scenario('mining')));
      w.player.carry.miner = carry;
      w.step();
      const u = w.unit('mn-1')!;
      expect(ownEngines(u)).toBeGreaterThan(KINDS.miner.stats.accel);
      u.stores = { spin: 0, rhythm: 0, heat: carry };
      w.step();
      expect(ownEngines(u)).toBeCloseTo(fullEngines('miner', 100), 6);
      expect(buildSnapshot(w, 1).units.find((x) => x.id === 'mn-1')!.carry).toBe(carry);
    }
  });

  it('a Miner holding today’s full store is no longer full', () => {
    const w = new World(scenarioSector(scenario('mining')));
    run(w, 300);
    w.unit('mn-1')!.stores = { spin: 0, rhythm: 0, heat: KINDS.miner.carry! };
    expect(noteOf(w.submit({ type: 'mine', unitId: 'mn-1', anomalyId: 'an' }))).toMatch(/store is full/);
    w.player.carry.miner = 300_000;
    expect(noteOf(w.submit({ type: 'mine', unitId: 'mn-1', anomalyId: 'an' }))).toBeNull();
  });

  it('a Tender at level 2 takes a Miner’s 400,000 on top of its own 200,000', () => {
    const w = new World(scenarioSector(scenario('mining')));
    w.player.carry.miner = 400_000;
    w.player.carry.tender = 600_000;
    w.step();
    const t = w.unit('tnd-1')!, m = w.unit('mn-1')!;
    t.stores = { spin: 0, rhythm: 0, heat: 200_000 };
    m.stores = { spin: 0, rhythm: 0, heat: 400_000 };
    expect(noteOf(w.submit({ type: 'transfer', unitId: 'tnd-1', targetId: 'mn-1' }))).toBeNull();
    for (let i = 0; i < 3000 && (t.order || i < 2); i++) w.step();
    expect(t.stores!.heat).toBeCloseTo(600_000, 0);
    expect(m.stores!.heat).toBeCloseTo(0, 0);
    // Full, it keeps the push it had full before.
    w.step();
    expect(ownEngines(t)).toBeCloseTo(fullEngines('tender', 100), 2);
  });
});

describe('the Anchor’s bigger charge', () => {
  const towWorld = (full?: number) => {
    const w = new World(
      scenarioSector({
        name: 'tow', laws: { G: 1, massScale: 0.15, c: 100 }, edge: 30000, economy: true,
        anomalies: [{ id: 'an', generator: 'ringFlow', params: { N: 5, F: 8.7 }, radius: 31, size: 31, pos: [0, 0, 0] }],
        units: [{ id: 'anc-1', kind: 'anchor', pos: [-121, 0, 0] }, { id: 'ms-1', kind: 'mothership', pos: [-8000, 0, 0], stores: { spin: 400, rhythm: 400, heat: 500_000 } }],
      }),
    );
    if (full) w.player.chargeFull.anchor = full;
    w.step();
    const an = w.anomaly('an')!;
    an.life = an.lifeMax = 1e9;
    an.evidence = { ...an.evidence, mass: { value: an.mass, sigma: 100, orbits: 0, observationId: 'o', confidence: 1, grade: 'good', reasons: [] } };
    return w;
  };

  it('its clock hold lasts 240 s at 120 rhythm, and its charge weighs what it holds', () => {
    const w = towWorld(120);
    const u = w.unit('anc-1')!;
    expect(w.chargeOf(u)).toEqual({ form: 'rhythm', full: 120, seconds: 240 });
    expect(w.massOf(u)).toBeCloseTo(KINDS.anchor.stats.mass + 120 / 10_000, 9);
    w.submit({ type: 'stabilize', unitId: 'anc-1', anomalyId: 'an', time: true, place: false });
    let empty = -1;
    for (let k = 0; k < 4000 && empty < 0; k++) {
      w.step();
      if ((u.charge ?? 0) <= 1e-9) empty = k / 10;
    }
    expect(empty).toBeGreaterThan(240);
    expect(empty).toBeLessThan(250);
  });

  it('the tow warning halves at 120, and goes quiet at 180, for the same tow', () => {
    const pct = (full?: number) => {
      const note = noteOf(towWorld(full).submit({ type: 'tow', unitId: 'anc-1', anomalyId: 'an', target: [1000, 0, 0] }));
      return note ? Number(/roughly (\d+)% of/.exec(note)![1]) : 0;
    };
    const base = pct();
    expect(base).toBeGreaterThan(200);
    expect(pct(120)).toBeCloseTo(base / 2, -1);
    expect(pct(180)).toBe(0);
  });
});

describe('saves', () => {
  it('a save taken after research carries every upgraded value', () => {
    const u = universeFor(SECTOR_01, 'upgrades-save');
    const p = u.home.player;
    p.carry.miner = 400_000;
    p.carry.tender = 450_000;
    p.chargeFull.anchor = 180;
    p.upgrades.minerStore = 2;
    for (let i = 0; i < 10; i++) u.step();
    const back = loadSnapshotSave(snapshotSave(u, takeSnapshot(u))).home.player;
    expect([back.carry, back.chargeFull, back.upgrades.minerStore]).toEqual([{ miner: 400_000, tender: 450_000 }, { anchor: 180 }, 2]);
  });
});
