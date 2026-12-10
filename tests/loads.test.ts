// Energy weighs, and slows whatever holds it (build order step 11f; design/done/GAME_01_11F_ECONOMY_PLAN.md):
// a store and a charge weigh E/c², and every ship's engines move what it carries, as the Mothership's
// already moved its docked ships. The Miner works where its engines, slowed by a full store, hold with a
// quarter to spare; the Tender is built for its load, takes its place on a working Miner's far side from
// the sighting, and once it has the load moves off straight out from it (step 11h; out of its path before).

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { Scenario } from '../src/shared/lab';
import { KINDS, fullEngines } from '../src/sim/kinds';
import { workingRange } from '../src/sim/mining';
import { dist3, len3 } from '../src/sim/math/vec';
import { scenarioSector } from '../src/sim/scenario';
import { ownEngines } from '../src/sim/units';
import { buildSnapshot } from '../src/sim/visibility';
import { World } from '../src/sim/world';

const scenario = (name: string) => JSON.parse(readFileSync(`lab/scenarios/${name}.json`, 'utf8')) as Scenario;
const C2 = 100 * 100;
const view = (w: World, id: string) => buildSnapshot(w, 1).units.find((u) => u.id === id)!;
const said = (w: World, re: RegExp) => w.events.filter((e) => re.test(e.text)).map((e) => e.text);

describe('a load slows its ship', () => {
  it('a full Miner keeps 40/60 of its engines, and its view says so', () => {
    const w = new World(scenarioSector(scenario('mining')));
    const u = w.unit('mn-1')!;
    w.step();
    expect(ownEngines(u)).toBeCloseTo(KINDS.miner.stats.accel, 9);
    expect(view(w, 'mn-1').engines).toBeUndefined();
    u.stores = { spin: 0, rhythm: 0, heat: KINDS.miner.carry! };
    w.step();
    expect(ownEngines(u)).toBeCloseTo((5 * 40) / 60, 9);
    expect(fullEngines('miner', 100)).toBeCloseTo((5 * 40) / 60, 9);
    expect(view(w, 'mn-1').engines).toBeCloseTo(3.33, 2);
  });

  it('a charge weighs E/c² too', () => {
    const w = new World(scenarioSector(scenario('mining')));
    const t = w.unit('tnd-1')!;
    t.stores = { spin: 0, rhythm: 0, heat: 0 };
    t.charge = 1;
    expect(w.massOf(t)).toBeCloseTo(KINDS.tender.stats.mass + KINDS.tender.charge!.full / C2, 9);
    t.charge = 0.5;
    expect(w.massOf(t)).toBeCloseTo(KINDS.tender.stats.mass + (0.5 * KINDS.tender.charge!.full) / C2, 9);
  });

  it("the Mothership's load is its docked ships, its store and its charge, as before", () => {
    const w = new World(scenarioSector(scenario('research')));
    const ms = w.units.find((u) => u.kind === 'mothership')!;
    w.step();
    const docked = w.units.filter((u) => u.dockedIn === ms.id).reduce((s, d) => s + w.massOf(d), 0);
    const store = ms.stores ? (ms.stores.spin + ms.stores.rhythm + ms.stores.heat) / C2 : 0;
    const charge = ((ms.charge ?? 0) * KINDS.mothership.charge!.full) / C2;
    // Worked out at the start of the tick; charges refilling during it move it by a hair.
    expect(ms.carried).toBeCloseTo(docked + store + charge + (ms.ballast ?? 0), 2);
  });

  it('the Tender, built for its load, keeps half its push full', () => {
    expect(KINDS.tender.stats.mass).toBe(30);
    expect(fullEngines('tender', 100)).toBeGreaterThan(0.49 * KINDS.tender.stats.accel);
    expect(fullEngines('tender', 100)).toBeGreaterThan(fullEngines('miner', 100));
  });
});

describe('beside the heaviest flow (the tender-heavy scenario)', () => {
  it('the Miner works where its engines, full, hold the pull with a quarter to spare', () => {
    const w = new World(scenarioSector(scenario('tender-heavy')));
    for (let i = 0; i < 900; i++) w.step();
    const u = w.unit('mn-1')!, an = w.anomaly('an')!;
    expect(an.mass).toBeGreaterThan(18_000);
    expect(u.order?.type).toBe('mine');
    const o = u.order as { offset: [number, number, number] };
    const want = workingRange(an.def.radius, an.mass, KINDS.miner.stats.radius, fullEngines('miner', 100), 1);
    expect(len3(o.offset)).toBeCloseTo(want, 3);
    expect(an.mass / (want * want)).toBeCloseTo(0.75 * fullEngines('miner', 100), 6);
  });

  it('a Tender takes the load on the far side, holds while it fills, then moves off straight out', () => {
    const w = new World(scenarioSector(scenario('tender-heavy')));
    const t = w.unit('tnd-1')!, an = w.anomaly('an')!;
    let worst = Infinity, done = -1;
    for (let i = 0; i < 3600; i++) {
      w.step();
      const transferring = t.order?.type === 'transfer' && t.order.phase === 'transferring';
      // Where the pull would beat its engines as they are now, loaded: it never comes that close.
      if (transferring || done >= 0) worst = Math.min(worst, dist3(t.pos, an.pos) / Math.sqrt(an.mass / ownEngines(t)));
      if (done < 0 && said(w, /^Tender took/).length) done = w.tick;
    }
    expect(done).toBeGreaterThan(0);
    const total = t.stores!.spin + t.stores!.rhythm + t.stores!.heat;
    expect(total).toBeCloseTo(KINDS.tender.carry!, 0);
    expect(worst).toBeGreaterThan(1.2);
    expect(said(w, /^Tender can't/)).toHaveLength(0);
    expect(said(w, /^Tender took 200,000 heat from Miner\. It moves off straight out from Anomaly α, clear of its pull\. Held still there, its own weight draws Anomaly α to it, slowly: move it on before long\.$/)).toHaveLength(1);
  });
});
