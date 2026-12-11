// Refuse the impossible, warn the uncertain (build order step 11e; CLAUDE.md › Rules). An order that
// may fall short on amounts goes ahead: its reply's note says what may fall short and why, from the
// player's own view, and the chronicle gives the same words as a `warning` line when it is carried out.
// An order the rules make impossible is still refused.

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SECTOR_01 } from '../src/content/sector01';
import type { Scenario } from '../src/shared/lab';
import { KINDS } from '../src/sim/kinds';
import { scenarioSector } from '../src/sim/scenario';
import { World } from '../src/sim/world';

const scenario = (name: string) => JSON.parse(readFileSync(`lab/scenarios/${name}.json`, 'utf8')) as Scenario;
const run = (w: World, ticks: number) => {
  for (let i = 0; i < ticks; i++) w.step();
};
const game = () => {
  const w = new World(SECTOR_01);
  w.step();
  return w;
};
const warnings = (w: World) => w.events.filter((e) => e.type === 'warning').map((e) => e.text);
const noteOf = (r: { ok: boolean; note?: string }) => (r.ok ? (r.note ?? null) : 'refused');
const weigh = (w: World, id: string, value = w.anomaly(id)!.mass) => {
  const an = w.anomaly(id)!;
  an.evidence = { ...an.evidence, mass: { value, sigma: Math.abs(value) * 0.02, orbits: 1, observationId: 'obs-test', confidence: 1, grade: 'good', reasons: [] } };
};
/** The lab's mining scenario, its 24-cell confirmed by its script (about 26 s in). */
const mining = () => {
  const w = new World(scenarioSector(scenario('mining')));
  run(w, 300);
  expect(w.anomaly('an')!.discovery?.tier).toBe('confirmed');
  return w;
};

describe('a warning travels', () => {
  it('as the reply’s note at once, and the same words in the chronicle, after the order’s own line', () => {
    const w = game();
    const r = w.submit({ type: 'build', unitId: 'ms-1', kind: 'anchor' });
    expect(r.ok).toBe(true);
    expect(warnings(w)).toEqual([]);
    w.step();
    expect(warnings(w)).toEqual([noteOf(r)]);
    const line = w.events.find((e) => e.type === 'warning')!;
    expect(line.refs.unitIds).toEqual(['ms-1']);
    const own = w.events.findIndex((e) => e.type === 'yard');
    expect(own).toBeGreaterThanOrEqual(0);
    expect(w.events.indexOf(line)).toBeGreaterThan(own);
  });

  it('says nothing when nothing may fall short', () => {
    const w = game();
    expect(w.submit({ type: 'build', unitId: 'ms-1', kind: 'gravimeter' })).toEqual({ ok: true });
    w.step();
    expect(warnings(w)).toEqual([]);
  });
});

describe('the impossible is still refused', () => {
  it('a ship following itself, a hold past its maximum, no charge to begin', () => {
    const w = mining();
    expect(w.submit({ type: 'follow', unitIds: ['ps-1'], targetId: 'ps-1' })).toEqual({ ok: false, error: 'a ship cannot follow itself' });
    expect(w.submit({ type: 'ballast', unitId: 'ms-1', amount: 1_600 }).ok).toBe(false);
    w.unit('anc-1')!.charge = 0.05;
    // In a world with an economy its charge comes back docked (it said "while not holding" before step 11e).
    expect(w.submit({ type: 'tow', unitId: 'anc-1', anomalyId: 'an', target: [300, 0, 0] })).toEqual({ ok: false, error: 'Anchor needs more charge to tow; it refills docked in the Mothership, from its rhythm' });
  });
});

describe('what may fall short', () => {
  it('a miner sent with its store full stops once tuned', () => {
    const w = mining();
    w.unit('mn-1')!.stores = { spin: KINDS.miner.carry!, rhythm: 0, heat: 0 };
    expect(noteOf(w.submit({ type: 'mine', unitId: 'mn-1', anomalyId: 'an' }))).toBe("Miner's store is full: once tuned it stops at once, unless it is emptied first (dock it, or send a Tender).");
  });

  it('a tow of a heavy flow may run the Anchor dry, roughly, by the weighing; a short tow of a light one says nothing', () => {
    const s = scenario('mining-heavy');
    const w = new World(scenarioSector({ ...s, units: [...s.units, { id: 'anc-1', kind: 'anchor', pos: [-160, 0, 60] }] }));
    run(w, 700);
    weigh(w, 'an');
    expect(noteOf(w.submit({ type: 'tow', unitId: 'anc-1', anomalyId: 'an', target: [600, 0, 0] }))).toMatch(/^Anchor may run out of charge before it gets Anomaly α there: by your weighing the tow takes roughly \d+% of a full charge(, Anomaly α's own motion of about \d+ u\/s off the way taken off first)?, and it has 100%\. Out of charge, it lets go, and Anomaly α coasts on\.$/);
    const light = mining();
    weigh(light, 'an');
    expect(light.submit({ type: 'tow', unitId: 'anc-1', anomalyId: 'an', target: [300, 0, 0] })).toEqual({ ok: true });
  });

  it('research past the station’s charge waits for a Tender', () => {
    const w = new World(scenarioSector(scenario('research')));
    w.step();
    w.unit('rs-1')!.charge = 0.1;
    expect(noteOf(w.submit({ type: 'research', unitId: 'rs-1', upgrade: 'fleet' }))).toBe('Research Station holds 40 rhythm, and Fleet limit 1 draws 100 as it goes: once its charge is spent it stops, and waits for a Tender to top it up.');
  });

  it('a transfer larger than the room, or than what there is, moves what it can', () => {
    const w = new World(scenarioSector(scenario('research')));
    w.step();
    expect(noteOf(w.submit({ type: 'transfer', unitId: 'tnd-1', targetId: 'ms-1', load: { form: 'rhythm', amount: 10_000 } }))).toBe("Tender can load only 400 rhythm of the 10,000 asked: Mothership's store holds 400.");
    w.unit('rs-1')!.charge = 0.5;
    expect(noteOf(w.submit({ type: 'transfer', unitId: 'tnd-1', targetId: 'rs-1' }))).toBe("Tender carries no rhythm: it has nothing to top up Research Station's charge with.");
    w.unit('tnd-1')!.stores = { spin: 1_000, rhythm: 0, heat: 0 };
    w.unit('ms-1')!.stores!.spin = 1_500;
    expect(noteOf(w.submit({ type: 'transfer', unitId: 'tnd-1', targetId: 'ms-1' }))).toBe("Mothership's store has room for only 500 more spin: the rest stays in Tender.");
    const m = mining();
    m.unit('tnd-1')!.stores = { spin: 0, rhythm: 0, heat: 290_000 };
    m.unit('mn-1')!.stores = { spin: 50_000, rhythm: 0, heat: 0 };
    expect(noteOf(m.submit({ type: 'transfer', unitId: 'tnd-1', targetId: 'mn-1' }))).toBe('Tender has room for 10,000, and Miner carries 50,000: the rest stays in Miner.');
  });
});
