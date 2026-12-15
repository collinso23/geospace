// The yard (build order step 11c, Part 2; design/GAME_01_YARD_PLAN.md): the Mothership builds ships from
// heat at the yard's pace, its weight unchanged (E = mc²: the heat becomes the ship); ballast built into
// its hold and cleared back to heat; the hold's maximum; the fleet limit, counted in every galaxy; one
// job at a time, and no ride while building.

import { describe, expect, it } from 'vitest';
import { SECTOR_01 } from '../src/content/sector01';
import { ENERGY } from '../src/sim/economy';
import { KINDS } from '../src/sim/kinds';
import { universeFor } from '../src/sim/session';
import { freezeUniverse, thawUniverse } from '../src/sim/snapshot';
import { engines, type Order } from '../src/sim/units';
import { buildSnapshot } from '../src/sim/visibility';
import { World } from '../src/sim/world';
import { YARD, buildSeconds } from '../src/sim/yard';

const run = (w: World, ticks: number) => {
  for (let i = 0; i < ticks; i++) w.step();
};
const err = (r: { ok: boolean; error?: string }) => (r.ok ? null : r.error);
const said = (w: World, re: RegExp) => w.events.filter((e) => re.test(e.text)).map((e) => e.text);
/** A new game's world, a tick in. */
function game(): World {
  const w = new World(SECTOR_01);
  w.step();
  return w;
}
/** The reactor's heat over these ticks, as weight (light speed 100). */
const reactor = (ticks: number) => (ENERGY.reactor * ticks * 0.1) / 1e4;

describe('the yard’s numbers', () => {
  it('builds at 5,000 heat a second, at least 30 s: small ships 30 s, a Tender 60 s, a Miner 80 s, an Anchor about 8 minutes', () => {
    expect([buildSeconds('gravimeter', 100), buildSeconds('witness_frame', 100), buildSeconds('tender', 100), buildSeconds('miner', 100), buildSeconds('anchor', 100)]).toEqual([30, 30, 60, 80, 500]);
    expect(YARD.fleetLimit).toBe(16);
    expect(YARD.maximum).toBe(3_000);
  });
});

describe('what it refuses', () => {
  it('no economy, not a Mothership, the Mothership itself, an unknown kind; short of heat it goes ahead, warned', () => {
    const w = game();
    expect(err(w.submit({ type: 'build', unitId: 'wf-1', kind: 'gravimeter' }))).toBe('Witness Frame cannot do that (needs a mothership)');
    expect(err(w.submit({ type: 'build', unitId: 'ms-1', kind: 'mothership' }))).toMatch(/can't build a Mothership/);
    expect(err(w.submit({ type: 'build', unitId: 'ms-1', kind: 'dragon' as never }))).toMatch(/^unknown kind/);
    // Short of heat (step 11e): the yard builds as heat comes in.
    expect(game().submit({ type: 'build', unitId: 'ms-1', kind: 'anchor' })).toEqual({ ok: true, note: "Mothership's store holds 500,005 heat, and an Anchor takes 2,500,000: the yard builds as heat comes in (the reactor makes 50 a second), and Mothership can't ride until it is done." });
    const none = new World({ ...SECTOR_01, economy: undefined });
    none.step();
    expect(err(none.submit({ type: 'build', unitId: 'ms-1', kind: 'gravimeter' }))).toMatch(/no economy/);
  });

  it('two yard orders in the same moment: the second sees the first, and queues behind it (step 12)', () => {
    const w = game();
    expect(w.submit({ type: 'build', unitId: 'ms-1', kind: 'gravimeter' }).ok).toBe(true);
    expect(w.submit({ type: 'build', unitId: 'ms-1', kind: 'flow_probe' })).toEqual({ ok: true, note: "Queued: build Flow Probe, first in Mothership's queue; paid when it starts, and checked again then." });
    w.step();
    expect(w.unit('ms-1')!.yard).toMatchObject({ job: 'ship', kind: 'gravimeter' });
    expect(w.unit('ms-1')!.jobs).toEqual([{ type: 'build', unitId: 'ms-1', kind: 'flow_probe' }]);
    // Ballast and a dock in the same moment count each other against the maximum.
    const v = game();
    v.player.maximum = 1_600;
    v.unit('ms-1')!.stores!.heat = 2_000_000;
    expect(v.submit({ type: 'ballast', unitId: 'ms-1', amount: 95 }).ok).toBe(true);
    expect(err(v.submit({ type: 'dock', unitIds: ['tnd-1'], mothershipId: 'ms-1' }))).toMatch(/^Mothership's hold is full: its hull and hold would weigh 1,625/);
  });

  it('one job at work, the next queued; no ride while building, and a job given while riding waits for its end', () => {
    const w = game();
    expect(w.submit({ type: 'build', unitId: 'ms-1', kind: 'gravimeter' }).ok).toBe(true);
    w.step();
    // A busy yard queues the next (step 12); this test cancels it, so the yard is idle after.
    expect(w.submit({ type: 'ballast', unitId: 'ms-1', amount: 1 }).ok).toBe(true);
    expect(err(w.submit({ type: 'cancelBuild', unitId: 'ms-1', job: 1 }))).toBeNull();
    expect(err(w.submit({ type: 'cancelBuild', unitId: 'ms-1', job: 2 }))).toBe("Mothership's yard has no job 2 waiting");
    w.step();
    expect(w.unit('ms-1')!.jobs).toBeUndefined();
    expect(err(w.submit({ type: 'ride', unitId: 'ms-1', anomalyId: 'x', target: [1, 2, 3] }))).toMatch(/no resolved anomaly|is building Gravimeter 2/);
    const an = w.anomalies.find((a) => a.detected && !a.faded);
    if (an) expect(err(w.submit({ type: 'ride', unitId: 'ms-1', anomalyId: an.def.id, target: [1, 2, 3] }))).toBe("Mothership is building Gravimeter 2: it can't ride until its yard is done (or cancelled)");
    expect(err(w.submit({ type: 'cancelBuild', unitId: 'ms-1' }))).toBeNull();
    w.step();
    expect(err(w.submit({ type: 'cancelBuild', unitId: 'ms-1' }))).toBe("Mothership's yard is idle");
    w.unit('ms-1')!.order = { type: 'ride', phase: 'riding' } as unknown as Order;
    // Given while riding (step 12), it waits in the queue for the ride's end.
    expect(w.submit({ type: 'build', unitId: 'ms-1', kind: 'gravimeter' }).ok).toBe(true);
    expect(w.unit('ms-1')!.jobs).toHaveLength(1);
  });

  it('the fleet limit counts every ship, docked or not, in every galaxy, and the one being built', () => {
    const w = game();
    w.player.fleetLimit = 10;
    expect(w.submit({ type: 'build', unitId: 'ms-1', kind: 'gravimeter' }).ok).toBe(true);
    run(w, 5);
    expect(w.fleetCount()).toBe(10);
    w.submit({ type: 'cancelBuild', unitId: 'ms-1' });
    w.step();
    w.unit('wf-1')!.dockedIn = 'ms-1';
    expect(w.fleetCount()).toBe(9);
    // A universe counts its other galaxy's ships too.
    const u = universeFor(SECTOR_01);
    u.player.fleetLimit = 10;
    u.galaxies[1].world.labAddShip({ id: 'gm-9', kind: 'gravimeter', name: 'Gravimeter 9', pos: [0, 0, 0] });
    u.step();
    expect(err(u.submit({ type: 'build', unitId: 'ms-1', kind: 'gravimeter' }))).toBe('the fleet is at its limit: 10 ships and structures, counting any being built; research the Fleet limit at a Research Station to raise it');
  });
});

describe('a ship built', () => {
  it('takes its time, keeps its home’s weight (the heat becomes the ship), and comes out docked, named and charged', () => {
    const w = game();
    const ms = w.unit('ms-1')!;
    const start = w.massOf(ms), heat = ms.stores!.heat;
    expect(w.submit({ type: 'build', unitId: 'ms-1', kind: 'tender' }).ok).toBe(true);
    for (let t = 1; t <= 595; t++) {
      w.step();
      // Only the reactor's heat adds weight: the build's heat weighs what it did in the store.
      expect(w.massOf(ms)).toBeCloseTo(start + reactor(t), 9);
    }
    expect(w.unit('tnd-2')).toBeUndefined();
    expect(buildSnapshot(w, 1).units.find((u) => u.id === 'ms-1')!.yard).toMatchObject({ job: 'ship', kind: 'tender', name: 'Tender 2', need: 300_000 });
    run(w, 10);
    const t2 = w.unit('tnd-2')!;
    expect(t2.name).toBe('Tender 2');
    expect(t2.dockedIn).toBe('ms-1');
    expect(t2.charge).toBe(1);
    expect(t2.stores).toEqual({ spin: 0, rhythm: 0, heat: 0 });
    expect(ms.yard).toBeUndefined();
    expect(w.massOf(ms)).toBeCloseTo(start + reactor(605), 9);
    expect(ms.stores!.heat).toBeCloseTo(heat - 300_000 + ENERGY.reactor * 60.5, 6);
    expect(said(w, /^Mothership built Tender 2: it is docked in Mothership\.$/)).toHaveLength(1);
    // Out, it takes orders.
    expect(w.submit({ type: 'undock', unitIds: ['tnd-2'] }).ok).toBe(true);
    w.step();
    expect(w.submit({ type: 'move', unitIds: ['tnd-2'], target: [50, 0, 50] }).ok).toBe(true);
  });

  it('numbers past every ship of its kind (wf-2, Witness Frame 2), and a Miner takes 80 s', () => {
    const w = game();
    w.submit({ type: 'build', unitId: 'ms-1', kind: 'witness_frame' });
    run(w, 305);
    expect(w.unit('wf-2')!.name).toBe('Witness Frame 2');
    w.submit({ type: 'build', unitId: 'ms-1', kind: 'miner' });
    run(w, 795);
    expect(w.unit('mn-2')).toBeUndefined();
    run(w, 10);
    expect(w.unit('mn-2')!.kind).toBe('miner');
  });

  it('a save taken mid-build carries on exactly', () => {
    const u = universeFor(SECTOR_01);
    u.step();
    u.submit({ type: 'build', unitId: 'ms-1', kind: 'flow_probe' });
    for (let i = 0; i < 100; i++) u.step();
    const copy = thawUniverse(freezeUniverse(u));
    for (let i = 0; i < 250; i++) u.step(), copy.step();
    expect(copy.home.unit('fp-2')?.dockedIn).toBe('ms-1');
    expect(freezeUniverse(copy)).toBe(freezeUniverse(u));
  });

  it('cancelled half way, its heat comes back', () => {
    const w = game();
    const heat = w.unit('ms-1')!.stores!.heat;
    w.submit({ type: 'build', unitId: 'ms-1', kind: 'miner' });
    run(w, 400);
    expect(w.unit('ms-1')!.stores!.heat).toBeLessThan(heat - 150_000);
    w.submit({ type: 'cancelBuild', unitId: 'ms-1' });
    w.step();
    expect(w.unit('ms-1')!.stores!.heat).toBeCloseTo(heat + ENERGY.reactor * 40.1, 6);
    expect(w.unit('mn-2')).toBeUndefined();
    expect(said(w, /^Mothership stops building Miner 2: 200,000 heat back in its store\.$/)).toHaveLength(1);
  });
});

describe('ballast', () => {
  it('builds at half a unit of weight a second, weighs in its home and loads its engines', () => {
    const w = game();
    const ms = w.unit('ms-1')!;
    const before = w.massOf(ms), pushed = engines(ms);
    expect(w.submit({ type: 'ballast', unitId: 'ms-1', amount: 10 }).ok).toBe(true);
    run(w, 100);
    expect(ms.ballast).toBeCloseTo(5, 6);
    run(w, 105);
    expect(ms.ballast).toBe(10);
    expect(ms.yard).toBeUndefined();
    // Heat became weight: only the reactor's adds.
    expect(w.massOf(ms)).toBeCloseTo(before + reactor(205), 9);
    expect(engines(ms)).toBeLessThan(pushed);
    expect(buildSnapshot(w, 1).units.find((u) => u.id === 'ms-1')!.ballast).toBe(10);
    expect(said(w, /^Mothership built its ballast: it carries 10 now\.$/)).toHaveLength(1);
  });

  it('only up to the hold’s maximum, and a ship docking past it is refused', () => {
    const w = game();
    const ms = w.unit('ms-1')!;
    expect(w.holdWeight(ms)).toBe(1_500);
    expect(err(w.submit({ type: 'ballast', unitId: 'ms-1', amount: 1_600 }))).toBe("Mothership's hold has room for 1,500 more: its hull and hold may weigh at most 3,000");
    expect(game().submit({ type: 'ballast', unitId: 'ms-1', amount: 100 })).toEqual({ ok: true, note: "Mothership's store holds 500,005 heat, and 100 of ballast takes 1,000,000: the yard builds it as heat comes in (the reactor makes 50 a second), and Mothership can't ride until it is done." });
    ms.ballast = 1_490;
    expect(w.submit({ type: 'dock', unitIds: ['wf-1'], mothershipId: 'ms-1' }).ok).toBe(true);
    expect(err(w.submit({ type: 'dock', unitIds: ['anc-1'], mothershipId: 'ms-1' }))).toMatch(/^Mothership's hold is full: its hull and hold would weigh 3,246, and may weigh at most 3,000/);
  });

  it('cleared, it comes back as heat; what the store has no room for radiates away', () => {
    const w = game();
    const ms = w.unit('ms-1')!;
    ms.ballast = 10;
    ms.stores!.heat = ENERGY.capacity.heat - 50_000;
    expect(err(w.submit({ type: 'ballast', unitId: 'ms-1', amount: -11 }))).toBe('Mothership carries 10 of ballast');
    expect(w.submit({ type: 'ballast', unitId: 'ms-1', amount: -10 }).ok).toBe(true);
    run(w, 205);
    expect(ms.ballast).toBeUndefined();
    expect(ms.stores!.heat).toBe(ENERGY.capacity.heat);
    expect(said(w, /^Mothership cleared its ballast: it carries 0 now, and .* heat came back to its store; .* radiated away \(the store was full\)\.$/)).toHaveLength(1);
  });

  it('clearing the ballast it shows is accepted, and clears all of it, warned of the heat that radiates away (step 11’s playtest)', () => {
    const w = game();
    const ms = w.unit('ms-1')!;
    // A cancelled job left 2,259.95, shown as 2,260.
    ms.ballast = 2259.95;
    expect(err(w.submit({ type: 'ballast', unitId: 'ms-1', amount: -2261 }))).toBe('Mothership carries 2,260 of ballast');
    const r = w.submit({ type: 'ballast', unitId: 'ms-1', amount: -2260 });
    expect(r).toMatchObject({ ok: true, note: expect.stringMatching(/^Mothership's store has room for about [\d,]+ more heat, and clearing 2,260 of ballast gives back 22,599,500: about [\d,]+ radiates away\.$/) });
    w.step();
    expect(ms.yard).toMatchObject({ job: 'clear', to: 0 });
    // Clearing a little, with room for it, says nothing.
    const w2 = game();
    w2.unit('ms-1')!.ballast = 10;
    expect(w2.submit({ type: 'ballast', unitId: 'ms-1', amount: -10 })).toEqual({ ok: true });
  });

  it('a build that brings the fleet to its limit says so, and how to raise it (step 11’s playtest)', () => {
    const w = game();
    w.player.fleetLimit = w.units.length + 1;
    expect(w.submit({ type: 'build', unitId: 'ms-1', kind: 'gravimeter' }).ok).toBe(true);
    w.step();
    expect(said(w, /^The fleet is at its limit/)).toEqual([`The fleet is at its limit: ${w.player.fleetLimit} ships and structures, counting Gravimeter 2; research the Fleet limit at a Research Station to raise it.`]);
  });
});

describe('the kinds it builds', () => {
  it('every kind but the home, each tagged', () => {
    expect(Object.values(KINDS).map((k) => k.tag)).toEqual(['wf', 'ps', 'fp', 'anc', 'tnd', 'gm', 'mn', 'ms', 'rs', 'lb']);
  });
});
