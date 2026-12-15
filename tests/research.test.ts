// Research and the first structure (build order step 11c, Part 3; design/GAME_01_RESEARCH_PLAN.md): the
// Research Station built by the yard and flown out to its place; upgrades researched from points, rhythm
// and time; what it refuses (pillar 5 for an upgrade not yet available); waiting for rhythm and a Tender's
// load and top-up; cancelling; a save mid-research.

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SECTOR_01 } from '../src/content/sector01';
import type { Scenario } from '../src/shared/lab';
import { UPGRADES } from '../src/sim/research';
import { scenarioSector, scenarioUniverse } from '../src/sim/scenario';
import { freezeUniverse, thawUniverse } from '../src/sim/snapshot';
import { buildSnapshot } from '../src/sim/visibility';
import { World } from '../src/sim/world';

const SCENARIO = JSON.parse(readFileSync('lab/scenarios/research.json', 'utf8')) as Scenario;
const run = (w: World, ticks: number) => {
  for (let i = 0; i < ticks; i++) w.step();
};
const err = (r: { ok: boolean; error?: string }) => (r.ok ? null : r.error);
const said = (w: World, re: RegExp) => w.events.filter((e) => re.test(e.text)).map((e) => e.text);
/** The lab's research scenario, a tick in: a station in place, a Tender, 1,000 points. */
function lab(): World {
  const w = new World(scenarioSector(SCENARIO));
  w.step();
  return w;
}

describe('the Research Station', () => {
  it('the yard builds it (300,000 heat, 60 s); undocked and flown out, it is in place for good', () => {
    const w = new World(SECTOR_01);
    w.step();
    expect(w.submit({ type: 'build', unitId: 'ms-1', kind: 'research_station' }).ok).toBe(true);
    run(w, 595);
    expect(w.unit('rs-1')).toBeUndefined();
    run(w, 10);
    const rs = w.unit('rs-1')!;
    expect([rs.name, rs.dockedIn, rs.charge]).toEqual(['Research Station 1', 'ms-1', 1]);
    expect(err(w.submit({ type: 'research', unitId: 'rs-1', upgrade: 'fleet' }))).toMatch(/is docked in Mothership/);
    expect(w.submit({ type: 'undock', unitIds: ['rs-1'] }).ok).toBe(true);
    w.step();
    expect(err(w.submit({ type: 'research', unitId: 'rs-1', upgrade: 'fleet' }))).toBe("Research Station 1 isn't in place: undock it and fly it to where it will work");
    expect(w.submit({ type: 'move', unitIds: ['rs-1'], target: [250, -12, 400] }).ok).toBe(true);
    run(w, 1500);
    expect(rs.placed).toBe(true);
    expect(said(w, /^Research Station 1 is in place: its engines are off for good/)).toHaveLength(1);
    expect(err(w.submit({ type: 'move', unitIds: ['rs-1'], target: [0, 0, 0] }))).toBe("Research Station 1 is in place: a structure's engines are off for good");
    expect(w.submit({ type: 'research', unitId: 'rs-1', upgrade: 'fleet' }).ok).toBe(false); // a new game has no points yet
  });
});

describe('what research refuses', () => {
  it('no economy, busy (also ordered this moment), at the last level, short of points', () => {
    const none = new World(scenarioSector({ ...SCENARIO, economy: undefined }));
    none.step();
    expect(err(none.submit({ type: 'research', unitId: 'rs-1', upgrade: 'fleet' }))).toMatch(/no economy/);
    const w = lab();
    expect(err(w.submit({ type: 'research', unitId: 'ms-1', upgrade: 'fleet' }))).toBe('Mothership cannot do that (needs a research station)');
    expect(w.submit({ type: 'research', unitId: 'rs-1', upgrade: 'fleet' }).ok).toBe(true);
    // A busy station queues the next (step 12), whether its research is at work or ordered this moment.
    expect(w.submit({ type: 'research', unitId: 'rs-1', upgrade: 'maximum' }).ok).toBe(true);
    w.step();
    expect(w.submit({ type: 'research', unitId: 'rs-1', upgrade: 'fleet' })).toEqual({ ok: true, note: "Queued: research Fleet limit 2, second in Research Station's queue; paid when it starts, and checked again then." });
    const v = lab();
    v.player.upgrades.maximum = 2;
    expect(err(v.submit({ type: 'research', unitId: 'rs-1', upgrade: 'maximum' }))).toBe('Mothership’s maximum is at its last level');
    v.player.research = 50;
    expect(err(v.submit({ type: 'research', unitId: 'rs-1', upgrade: 'fleet' }))).toBe('Fleet limit 1 takes 100 research points, and you have 50');
  });

  it('the same upgrade at another station', () => {
    const w = lab();
    w.labAddShip({ id: 'rs-2', kind: 'research_station', name: 'Research Station 2', pos: [-400, 0, 0], placed: true });
    expect(w.submit({ type: 'research', unitId: 'rs-1', upgrade: 'fleet' }).ok).toBe(true);
    expect(err(w.submit({ type: 'research', unitId: 'rs-2', upgrade: 'fleet' }))).toBe('Fleet limit is already being researched');
    w.step();
    expect(err(w.submit({ type: 'research', unitId: 'rs-2', upgrade: 'fleet' }))).toBe('Fleet limit is already being researched at Research Station');
    expect(w.submit({ type: 'research', unitId: 'rs-2', upgrade: 'maximum' }).ok).toBe(true);
  });

  it('an upgrade whose kind is not found yet: missing from the view, and refused in an unknown one’s words (pillar 5)', () => {
    const real = UPGRADES.fleet;
    UPGRADES.fleet = { ...real, requires: 'a kind not yet confirmed' };
    try {
      const w = lab();
      // The rest (step 11h's three among them) name ships, not sightings: none waits on a kind.
      expect(buildSnapshot(w, 1).economy!.upgrades.map((u) => u.id)).toEqual(['maximum', 'minerStore', 'tenderStore', 'anchorCharge']);
      const unknown = err(w.submit({ type: 'research', unitId: 'rs-1', upgrade: 'warp' }));
      expect(unknown).toBe('unknown upgrade (known: maximum, minerStore, tenderStore, anchorCharge)');
      expect(err(w.submit({ type: 'research', unitId: 'rs-1', upgrade: 'fleet' }))).toBe(unknown);
      w.player.firstKinds.add('a kind not yet confirmed');
      expect(buildSnapshot(w, 1).economy!.upgrades.map((u) => u.id)).toEqual(['fleet', 'maximum', 'minerStore', 'tenderStore', 'anchorCharge']);
    } finally {
      UPGRADES.fleet = real;
    }
  });
});

describe('a level researched', () => {
  it('points paid at the start, rhythm drawn over a minute; the fleet limit then 20, and a 17th ship can be built', () => {
    const w = lab();
    for (let i = 4; i <= 16; i++) w.labAddShip({ id: `gm-${i}`, kind: 'gravimeter', name: `Gravimeter ${i}`, pos: [i * 10, 50, 0] });
    w.step();
    expect(w.fleetCount()).toBe(16);
    expect(err(w.submit({ type: 'build', unitId: 'ms-1', kind: 'gravimeter' }))).toMatch(/at its limit: 16/);
    expect(w.submit({ type: 'research', unitId: 'rs-1', upgrade: 'fleet' }).ok).toBe(true);
    w.step();
    expect(w.player.research).toBe(900);
    expect(buildSnapshot(w, 1).units.find((u) => u.id === 'rs-1')!.researching).toMatchObject({ upgrade: 'fleet', label: 'Fleet limit', level: 1, need: 100 });
    run(w, 590);
    expect(w.player.fleetLimit).toBe(16);
    run(w, 10);
    expect(w.player.fleetLimit).toBe(20);
    expect(w.unit('rs-1')!.charge).toBeCloseTo(0.75, 9);
    expect(said(w, /^Research Station finished Fleet limit 1: the fleet may have 20 ships and structures\.$/)).toHaveLength(1);
    expect(w.submit({ type: 'build', unitId: 'ms-1', kind: 'gravimeter' }).ok).toBe(true);
    expect(buildSnapshot(w, 1).economy!.upgrades[0]).toMatchObject({ id: 'fleet', level: 1, now: 20, next: { points: 200, value: 24 } });
  });

  it('the maximum: 3,400, then 3,800, then no further', () => {
    const w = lab();
    w.submit({ type: 'research', unitId: 'rs-1', upgrade: 'maximum' });
    run(w, 605);
    expect(w.player.maximum).toBe(3_400);
    w.submit({ type: 'research', unitId: 'rs-1', upgrade: 'maximum' });
    run(w, 1205);
    expect(w.player.maximum).toBe(3_800);
    expect(w.player.research).toBe(700);
    expect(err(w.submit({ type: 'research', unitId: 'rs-1', upgrade: 'maximum' }))).toBe('Mothership’s maximum is at its last level');
  });

  it('short of charge it waits; a Tender loads rhythm from the store, tops it up, and it goes on', () => {
    const w = lab();
    const rs = w.unit('rs-1')!, ms = w.unit('ms-1')!, t = w.unit('tnd-1')!;
    rs.charge = 0.1;
    w.submit({ type: 'research', unitId: 'rs-1', upgrade: 'fleet' });
    run(w, 400);
    expect(rs.researching!.waiting).toBe(true);
    expect(said(w, /^Research Station waits for rhythm/)).toHaveLength(1);
    const rhythm = ms.stores!.rhythm;
    expect(w.submit({ type: 'transfer', unitId: 'tnd-1', targetId: 'ms-1', load: { form: 'rhythm', amount: 100 } }).ok).toBe(true);
    run(w, 600);
    expect(t.order).toBeNull();
    expect(t.stores!.rhythm).toBeCloseTo(100, 6);
    expect(ms.stores!.rhythm).toBeCloseTo(rhythm - 100, 6);
    expect(said(w, /^Tender loaded 100 rhythm from Mothership\.$/)).toHaveLength(1);
    expect(w.submit({ type: 'transfer', unitId: 'tnd-1', targetId: 'rs-1' }).ok).toBe(true);
    run(w, 900);
    expect(said(w, /^Tender topped up Research Station's charge with 100 rhythm/)).toHaveLength(1);
    run(w, 700);
    expect(w.player.fleetLimit).toBe(20);
    // A load from anything but a home is refused.
    expect(err(w.submit({ type: 'transfer', unitId: 'tnd-1', targetId: 'rs-1', load: { form: 'rhythm', amount: 10 } }))).toBe("a Tender loads only from a Mothership's store, not from Research Station");
  });

  it('cancelled, its points come back; the rhythm spent stays spent', () => {
    const w = lab();
    w.submit({ type: 'research', unitId: 'rs-1', upgrade: 'fleet' });
    run(w, 300);
    expect(w.player.research).toBe(900);
    w.submit({ type: 'cancelResearch', unitId: 'rs-1' });
    w.step();
    expect(w.player.research).toBe(1_000);
    expect(w.player.upgrades.fleet).toBeUndefined();
    expect(w.unit('rs-1')!.charge).toBeLessThan(0.9);
    expect(said(w, /^Research Station stops researching Fleet limit 1: its 100 points come back/)).toHaveLength(1);
    expect(err(w.submit({ type: 'cancelResearch', unitId: 'rs-1' }))).toBe("Research Station isn't researching anything");
  });

  it('a save taken mid-research carries on exactly', () => {
    const u = scenarioUniverse(SCENARIO);
    u.step();
    u.submit({ type: 'research', unitId: 'rs-1', upgrade: 'fleet' });
    for (let i = 0; i < 200; i++) u.step();
    const copy = thawUniverse(freezeUniverse(u));
    for (let i = 0; i < 500; i++) u.step(), copy.step();
    expect(copy.player.fleetLimit).toBe(20);
    expect(freezeUniverse(copy)).toBe(freezeUniverse(u));
  });
});
