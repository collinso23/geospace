// The miner and the Tender's transfer (build order step 11b; design/GAME_01_MINER_PLAN.md): a confirmed
// sighting drained by tides into a miner's store, its motion slowed and its weight lowered as tidal
// heat in reverse, the change noted, the books kept; the miner circling as it works, so it doesn't tow
// the sighting away; a full store, unloading when docked; and the Tender taking a miner's store,
// unloading into the Mothership and topping up an Anchor's charge.

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SECTOR_01 } from '../src/content/sector01';
import type { Scenario } from '../src/shared/lab';
import { noStores } from '../src/sim/economy';
import { KINDS } from '../src/sim/kinds';
import { MINING, drawPower, formOf } from '../src/sim/mining';
import { internalEnergy } from '../src/sim/physics';
import { applyEdit } from '../src/sim/labView';
import { scenarioSector } from '../src/sim/scenario';
import { worldTotals } from '../src/sim/totals';
import { World } from '../src/sim/world';

const SCENARIO = JSON.parse(readFileSync('lab/scenarios/mining.json', 'utf8')) as Scenario;
const run = (w: World, ticks: number) => {
  for (let i = 0; i < ticks; i++) w.step();
};
/** The lab's mining scenario, its 24-cell confirmed by its script (about 26 s in). */
function confirmed(): World {
  const w = new World(scenarioSector(SCENARIO));
  run(w, 300);
  expect(w.anomaly('an')!.discovery?.tier).toBe('confirmed');
  return w;
}
const energyOf = (w: World, id = 'an') => {
  const a = w.anomaly(id)!;
  return internalEnergy({ mass: a.mass, size: a.def.size ?? a.def.radius, energy: a.meanEnergy, pace: a.pace, rest: a.restMass });
};
const said = (w: World, re: RegExp) => w.events.filter((e) => re.test(e.text)).map((e) => e.text);
const err = (r: { ok: boolean; error?: string }) => (r.ok ? null : r.error);

describe('the order', () => {
  it('only a confirmed sighting, not one weighed below zero, by a miner, in a world with an economy', () => {
    const fresh = new World(scenarioSector(SCENARIO));
    fresh.step();
    expect(err(fresh.submit({ type: 'mine', unitId: 'mn-1', anomalyId: 'an' }))).toMatch(/confirm Anomaly α first/);
    const w = confirmed();
    expect(err(w.submit({ type: 'mine', unitId: 'wf-1', anomalyId: 'an' }))).toMatch(/cannot do that/);
    const an = w.anomaly('an')!;
    const real = an.evidence.mass;
    an.evidence = { ...an.evidence, mass: { value: -50, sigma: 5, orbits: 0, observationId: 'obs-test', confidence: 1, grade: 'good', reasons: [] } };
    expect(err(w.submit({ type: 'mine', unitId: 'mn-1', anomalyId: 'an' }))).toMatch(/weighs below zero/);
    an.evidence = { ...an.evidence, mass: real };
    expect(w.submit({ type: 'mine', unitId: 'mn-1', anomalyId: 'an' }).ok).toBe(true);
    const none = new World(scenarioSector({ ...SCENARIO, economy: undefined }));
    run(none, 300);
    expect(err(none.submit({ type: 'mine', unitId: 'mn-1', anomalyId: 'an' }))).toMatch(/no economy/);
  });

  it('the forms by family, and a draw that falls with distance and with the motion’s rate', () => {
    expect([formOf('mirrorShape'), formOf('shrinkingMaps'), formOf('phaseFlow'), formOf('ringFlow'), formOf('triadFlow')]).toEqual(['spin', 'spin', 'rhythm', 'heat', 'heat']);
    const p = (r: number, omega: number) => drawPower({ G: 1, R: 30, omega, r, E: 1e12 });
    expect(p(80, 0.3) / p(40, 0.3)).toBeCloseTo(1 / 64, 9);
    expect(p(40, 0.15) / p(40, 0.3)).toBeCloseTo(0.5, 9);
    // A light body: at most a twentieth of its motion's energy each turn.
    expect(drawPower({ G: 1, R: 30, omega: 0.3, r: 40, E: 1000 })).toBeCloseTo((MINING.perTurn * 1000 * 0.3) / (2 * Math.PI), 9);
  });
});

describe('mining a sighting', () => {
  it('slows it and lightens it as tidal heat in reverse, notes the change, and fills the store with spin', () => {
    const w = confirmed();
    const an = w.anomaly('an')!;
    const mass = an.mass, E = energyOf(w);
    expect(w.submit({ type: 'mine', unitId: 'mn-1', anomalyId: 'an' }).ok).toBe(true);
    run(w, 1800);
    expect(said(w, /is tuned to Anomaly α's motion: drawing its spin/)).toHaveLength(1);
    const spin = w.unit('mn-1')!.stores!.spin;
    expect(spin).toBeGreaterThan(300);
    expect(an.pace).toBeLessThan(0.9);
    // Its motion lost what was drawn (the store got 90% of it; the last of it waits to come out in the
    // next 1% step), and it weighs that much less, ΔE/c².
    const lost = E - energyOf(w);
    expect(lost + (an.drainPending ?? 0)).toBeCloseTo(spin / MINING.share.spin, 6);
    expect(mass - an.mass).toBeCloseTo(lost / 1e4, 6);
    expect(said(w, /changed: its motion slowed ×0\.95 as Miner drew on it/).length).toBeGreaterThan(0);
    expect(an.discovery!.changedSince).toBeDefined();
  });

  it('circles as it works, so it doesn’t tow the sighting away: alone with it, the sighting only wobbles', () => {
    const w = confirmed();
    // Nothing else to pull it: the miner and the sighting alone.
    expect(applyEdit(w, { kind: 'remove', ids: ['wf-1', 'ps-1', 'ps-2', 'fp-1', 'tnd-1', 'anc-1', 'ms-1'] })).toBeNull();
    // It already drifts from what the ships did before: what matters is how its motion changes.
    const v0 = [...w.anomaly('an')!.vel];
    w.submit({ type: 'mine', unitId: 'mn-1', anomalyId: 'an' });
    let most = 0;
    for (let i = 0; i < 3000; i++) {
      w.step();
      const v = w.anomaly('an')!.vel;
      most = Math.max(most, Math.hypot(v[0] - v0[0], v[1] - v0[1], v[2] - v0[2]));
    }
    // Held still on one side, 40 of weight 37 out would tow 82 at 0.03 u/s²: 9 u/s faster in 5 minutes.
    // Circling, its pull turns, and the sighting's motion only swings by about a/ω (under 1 u/s).
    expect(most).toBeLessThan(1.5);
    expect(w.unit('mn-1')!.order?.type).toBe('mine');
  });

  it('stops when its store is full, and says what it gathered', () => {
    const w = confirmed();
    w.unit('mn-1')!.stores = { spin: 0, rhythm: 0, heat: KINDS.miner.carry! - 20 };
    w.submit({ type: 'mine', unitId: 'mn-1', anomalyId: 'an' });
    run(w, 1200);
    expect(w.unit('mn-1')!.order).toBeNull();
    expect(said(w, /stops mining Anomaly α: its store is full\. It gathered 20 spin\./)).toHaveLength(1);
  });

  it('draws nothing from a sighting that weighs below zero, and says so', () => {
    const w = confirmed();
    w.submit({ type: 'mine', unitId: 'mn-1', anomalyId: 'an' });
    run(w, 400);
    const an = w.anomaly('an')!;
    an.mass = -an.mass;
    run(w, 2);
    expect(said(w, /stops mining Anomaly α: it weighs below zero/)).toHaveLength(1);
  });

  it('keeps the books: what is drawn out of a sighting’s motion is counted as carried off', () => {
    // No ships here, so the book closes; a drain set waiting is taken out at once.
    const w = new World(scenarioSector({ name: 'drain-book', laws: SCENARIO.laws, edge: 20000, anomalies: SCENARIO.anomalies, units: [] }));
    w.step();
    const before = worldTotals(w).energy, scale = worldTotals(w).energyScale;
    w.anomaly('an')!.drainPending = 0.3 * energyOf(w);
    run(w, 50);
    expect(w.anomaly('an')!.pace).toBeCloseTo(Math.sqrt(0.7), 6);
    expect(Math.abs(worldTotals(w).energy - before)).toBeLessThanOrEqual(1e-9 * Math.max(scale, Math.abs(before)));
  });
});

describe('unloading and the Tender', () => {
  it('a docked miner unloads into the Mothership, 5,000 a second', () => {
    const w = confirmed();
    const ms = w.unit('ms-1')!, mn = w.unit('mn-1')!;
    mn.stores = { spin: 1_000, rhythm: 0, heat: 20_000 };
    mn.dockedIn = 'ms-1';
    const before = { ...ms.stores! };
    run(w, 10);
    expect(ms.stores!.spin - before.spin).toBeCloseTo(1_000, 6);
    expect(mn.stores!.heat).toBeCloseTo(20_000 - (5_000 - 1_000), 6);
  });

  it('takes a miner’s store, unloads it into the Mothership, and tops up an Anchor in the field', () => {
    const w = confirmed();
    const t = w.unit('tnd-1')!, ms = w.unit('ms-1')!, anc = w.unit('anc-1')!;
    w.unit('mn-1')!.stores = { spin: 800, rhythm: 0, heat: 0 };
    expect(w.submit({ type: 'transfer', unitId: 'tnd-1', targetId: 'mn-1' }).ok).toBe(true);
    run(w, 600);
    expect(t.order).toBeNull();
    expect(t.stores!.spin).toBeCloseTo(800, 6);
    expect(said(w, /^Tender took 800 spin from Miner\.$/)).toHaveLength(1);
    const spin = ms.stores!.spin;
    expect(w.submit({ type: 'transfer', unitId: 'tnd-1', targetId: 'ms-1' }).ok).toBe(true);
    run(w, 1800);
    expect(ms.stores!.spin - spin).toBeCloseTo(800, 6);
    expect(said(w, /^Tender unloaded 800 spin into Mothership\.$/)).toHaveLength(1);
    t.stores = { spin: 0, rhythm: 500, heat: 0 };
    anc.charge = 0.2;
    expect(w.submit({ type: 'transfer', unitId: 'tnd-1', targetId: 'anc-1' }).ok).toBe(true);
    run(w, 1500);
    // A full charge is 600 rhythm: 480 tops it up from a fifth, and the rest stays with the Tender.
    expect(anc.charge).toBeCloseTo(1, 6);
    expect(t.stores!.rhythm).toBeCloseTo(20, 6);
    expect(said(w, /^Tender topped up Anchor's charge with 480 rhythm \(100%\)\.$/)).toHaveLength(1);
  });

  it('refuses what has nothing to transfer, or no economy; out in the field it refills its own charge from its rhythm', () => {
    const w = confirmed();
    expect(err(w.submit({ type: 'transfer', unitId: 'tnd-1', targetId: 'wf-1' }))).toMatch(/has nothing to transfer/);
    expect(err(w.submit({ type: 'transfer', unitId: 'tnd-1', targetId: 'tnd-1' }))).toMatch(/another ship/);
    const t = w.unit('tnd-1')!;
    t.stores = { ...noStores(), rhythm: 300 };
    t.charge = 0;
    run(w, 2401);
    expect(t.charge).toBeCloseTo(1, 6);
    expect(t.stores.rhythm).toBeCloseTo(0, 6);
  });
});

describe('the starting fleet', () => {
  it('has a miner, with an empty store', () => {
    const w = new World(SECTOR_01);
    const mn = w.unit('mn-1')!;
    expect(mn.kind).toBe('miner');
    expect(mn.stores).toEqual(noStores());
  });
});
