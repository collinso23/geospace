// The Mothership (build order step 10b): the fleet's home, built heavy (1,000). Ships dock in it: each
// flies alongside and docks, and from then on does nothing (it sees nothing, takes no order but undock)
// and rides as part of its weight. Undocked, they come out beside it, clear of its hull, moving with it.

import { describe, expect, it } from 'vitest';
import type { Scenario } from '../src/shared/lab';
import type { Vec3 } from '../src/shared/protocol';
import { runSession, replay } from '../src/sim/session';
import { scenarioSector } from '../src/sim/scenario';
import { KINDS } from '../src/sim/kinds';
import { DOCK, UNIT_STATS } from '../src/sim/units';
import { buildSnapshot } from '../src/sim/visibility';
import { World } from '../src/sim/world';

/** What a ship's charge weighs: its energy over c², light speed 100 (build order step 11f). */
const chargeOf = (w: World, id: string) => {
  const u = w.unit(id)!, c = KINDS[u.kind].charge;
  return c ? ((u.charge ?? 0) * c.full) / 10_000 : 0;
};

const laws = { G: 1, massScale: 0.15, c: 100 };
const d = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const fleet: Scenario['units'] = [
  { id: 'ms-1', kind: 'mothership', pos: [0, 0, 0] },
  { id: 'wf-1', kind: 'witness_frame', pos: [70, 0, 0] },
  { id: 'tnd-1', kind: 'tender', pos: [0, 60, 0] },
  { id: 'anc-1', kind: 'anchor', pos: [-90, 0, 0] },
];

function world(anomalies: Scenario['anomalies'] = [], units = fleet): World {
  const w = new World(scenarioSector({ name: 'dock', laws, edge: 1e6, anomalies, units }));
  w.step();
  return w;
}
function until(w: World, ticks: number, done: () => boolean): number {
  for (let t = 0; t < ticks; t++) {
    w.step();
    if (done()) return t;
  }
  return ticks;
}
/** Docks these ships and runs until every one is in. */
function dock(w: World, ids: string[]): void {
  expect(w.submit({ type: 'dock', unitIds: ids, mothershipId: 'ms-1' })).toEqual({ ok: true });
  until(w, 1500, () => ids.every((id) => w.unit(id)!.dockedIn === 'ms-1'));
  for (const id of ids) expect(w.unit(id)!.dockedIn).toBe('ms-1');
}

describe('docking in the Mothership', () => {
  it('each ship flies alongside and docks, leaves space, and adds its weight', () => {
    const w = world();
    expect(w.massOf(w.unit('ms-1')!)).toBeCloseTo(UNIT_STATS.mothership.mass + chargeOf(w, 'ms-1'), 9);
    expect(w.submit({ type: 'dock', unitIds: ['wf-1', 'tnd-1'], mothershipId: 'ms-1' })).toEqual({ ok: true });
    w.step();
    expect(buildSnapshot(w, 1).units.find((u) => u.id === 'wf-1')!.order).toMatchObject({ type: 'dock', targetId: 'ms-1' });
    until(w, 1500, () => !!w.unit('wf-1')!.dockedIn && !!w.unit('tnd-1')!.dockedIn);
    expect(w.unit('wf-1')!.dockedIn).toBe('ms-1');
    expect(w.unit('tnd-1')!.dockedIn).toBe('ms-1');
    expect(w.events.filter((e) => /docked in/.test(e.text)).map((e) => e.text).sort()).toEqual(['Tender docked in Mothership.', 'Witness Frame docked in Mothership.']);
    // Out of space: no body of its own; its weight is the Mothership's now.
    expect(w.unitBodies().map((b) => b.id).sort()).toEqual(['anc-1', 'ms-1']);
    const weight = UNIT_STATS.mothership.mass + UNIT_STATS.witness_frame.mass + UNIT_STATS.tender.mass + chargeOf(w, 'ms-1') + chargeOf(w, 'tnd-1');
    expect(w.unitBodies().find((b) => b.id === 'ms-1')!.mass).toBeCloseTo(weight, 9);
    expect(w.massOf(w.unit('ms-1')!)).toBeCloseTo(weight, 9);
    // The view says where it is; it has no order.
    const v = buildSnapshot(w, 1).units.find((u) => u.id === 'wf-1')!;
    expect(v.dockedIn).toBe('ms-1');
    expect(v.order).toBeNull();
  });

  it('a docked ship rides with the Mothership wherever it goes', () => {
    const w = world();
    dock(w, ['wf-1']);
    expect(w.submit({ type: 'move', unitIds: ['ms-1'], target: [300, 0, 0] })).toEqual({ ok: true });
    until(w, 3000, () => !w.unit('ms-1')!.order);
    const ms = w.unit('ms-1')!, wf = w.unit('wf-1')!;
    expect(d(ms.pos, [0, 0, 0])).toBeGreaterThan(250);
    expect(wf.pos).toEqual(ms.pos);
    expect(wf.vel).toEqual(ms.vel);
  });

  it('docked, a ship sees nothing', () => {
    // 300 out: inside the Witness Frame's reach (400), beyond the Mothership's (150).
    const tess = { generator: 'mirrorShape', params: { mirrors: 4, m1: 4, m2: 3, m3: 3, off: 1, omega1: 0.27, omega2: 0.19 }, radius: 24 };
    const units: Scenario['units'] = [
      { id: 'ms-1', kind: 'mothership', pos: [0, 0, 0] },
      { id: 'wf-1', kind: 'witness_frame', pos: [40, 0, 0] },
    ];
    // Found as the game finds things (not the lab's way, where every sighting starts found).
    const found = () => {
      const w = new World(scenarioSector({ name: 'dock', laws, edge: 1e6, finding: 'game', anomalies: [{ id: 'an', ...tess, pos: [0, 0, 1400] }], units }));
      w.step();
      return w;
    };
    const forget = (w: World) => {
      expect(w.anomaly('an')!.detected).toBeFalsy();
      w.anomaly('an')!.pos = [0, 0, 324];
    };
    const w = found();
    forget(w);
    until(w, 20, () => false);
    expect(w.anomaly('an')!.detected).toBe(true);
    const w2 = found();
    dock(w2, ['wf-1']);
    forget(w2);
    until(w2, 20, () => false);
    expect(w2.anomaly('an')!.detected).toBe(false);
  });

  it('undocked, ships come out beside it, clear of its hull, moving with it', () => {
    const w = world();
    dock(w, ['wf-1', 'tnd-1']);
    expect(w.submit({ type: 'move', unitIds: ['ms-1'], target: [400, 0, 0] })).toEqual({ ok: true });
    until(w, 80, () => false);
    const ms = w.unit('ms-1')!;
    expect(Math.hypot(...ms.vel)).toBeGreaterThan(1);
    expect(w.submit({ type: 'undock', unitIds: ['wf-1', 'tnd-1'] })).toEqual({ ok: true });
    w.step();
    for (const id of ['wf-1', 'tnd-1']) {
      const u = w.unit(id)!;
      expect(u.dockedIn).toBeUndefined();
      expect(d(u.pos, ms.pos)).toBeGreaterThan(UNIT_STATS.mothership.radius + UNIT_STATS[u.kind].radius);
      expect(d(u.pos, ms.pos)).toBeLessThan(120);
      expect(d(u.vel, ms.vel)).toBeLessThan(1);
    }
    expect(d(w.unit('wf-1')!.pos, w.unit('tnd-1')!.pos)).toBeGreaterThan(UNIT_STATS.witness_frame.radius + UNIT_STATS.tender.radius);
    expect(w.events.some((e) => e.text === 'Witness Frame, Tender: undocked from Mothership, flying clear of its pull.')).toBe(true);
    expect(w.massOf(ms)).toBeCloseTo(UNIT_STATS.mothership.mass + chargeOf(w, 'ms-1'), 9);
    expect(w.unitBodies()).toHaveLength(4);
  });

  it('a ship coming out launches straight out, clear of the Mothership’s pull, its order waiting (step 11’s playtest)', () => {
    // At the Mothership's maximum (ballast to 3,760): a Miner sent across the Mothership fell to its
    // centre and gave up (finding 6).
    const w = world([], [
      { id: 'ms-1', kind: 'mothership', pos: [0, 0, 0], ballast: 2260 },
      { id: 'mn-1', kind: 'miner', pos: [60, 0, 0] },
    ]);
    w.player.maximum = 3800; // researched to its most
    dock(w, ['mn-1']);
    expect(w.submit({ type: 'undock', unitIds: ['mn-1'] })).toEqual({ ok: true });
    w.step();
    const mn = w.unit('mn-1')!, ms = w.unit('ms-1')!;
    expect(mn.launch).toBe('ms-1');
    expect(buildSnapshot(w, 1).units.find((u) => u.id === 'mn-1')!.launching).toBe(true);
    // Its move straight across the Mothership waits, and the reply says so.
    const across: Vec3 = [-2 * mn.pos[0], -2 * mn.pos[1], -2 * mn.pos[2]];
    expect(w.submit({ type: 'move', unitIds: ['mn-1'], target: across })).toEqual({ ok: true, note: "Miner flies clear of Mothership's pull first, then turns to the order." });
    until(w, 600, () => !mn.launch);
    expect(mn.launch).toBeUndefined();
    // Clear: the Mothership's pull takes at most a quarter of its engines there.
    expect((w.massOf(ms) / d(mn.pos, ms.pos) ** 2)).toBeLessThan(0.26 * 5);
    until(w, 3000, () => !mn.order);
    expect(mn.order).toBeNull();
    expect(d(mn.pos, across)).toBeLessThan(10);
    expect(w.events.some((e) => /can't go further/.test(e.text))).toBe(false);
  });

  it('refuses what it can’t do, saying why', () => {
    const w = world();
    dock(w, ['wf-1']);
    expect(w.submit({ type: 'move', unitIds: ['wf-1'], target: [0, 0, 100] })).toEqual({ ok: false, error: 'Witness Frame is docked in Mothership: undock it first' });
    expect(w.submit({ type: 'follow', unitIds: ['anc-1'], targetId: 'wf-1' })).toEqual({ ok: false, error: 'Witness Frame is docked in Mothership: undock it first' });
    expect(w.submit({ type: 'beam', unitId: 'tnd-1', mode: 'narrow', targetId: 'wf-1' })).toMatchObject({ ok: false, error: expect.stringMatching(/not one docked/) });
    expect(w.submit({ type: 'dock', unitIds: ['wf-1'], mothershipId: 'ms-1' })).toMatchObject({ ok: false, error: expect.stringMatching(/docked in Mothership/) });
    expect(w.submit({ type: 'dock', unitIds: ['ms-1'], mothershipId: 'ms-1' })).toMatchObject({ ok: false, error: expect.stringMatching(/the home the others dock in/) });
    expect(w.submit({ type: 'dock', unitIds: ['tnd-1'], mothershipId: 'anc-1' })).toMatchObject({ ok: false, error: expect.stringMatching(/needs a mothership/) });
    expect(w.submit({ type: 'dock', unitIds: [], mothershipId: 'ms-1' })).toEqual({ ok: false, error: 'no units' });
    expect(w.submit({ type: 'undock', unitIds: ['tnd-1'] })).toEqual({ ok: false, error: 'Tender isn’t docked'.replace('’', "'") });
  });

  it('a ship following one that docks stops and holds', () => {
    const w = world();
    expect(w.submit({ type: 'follow', unitIds: ['anc-1'], targetId: 'wf-1' })).toEqual({ ok: true });
    dock(w, ['wf-1']);
    until(w, 5, () => false);
    expect(w.unit('anc-1')!.order).toBeNull();
    expect(w.events.some((e) => e.text === 'Anchor stops following: Witness Frame docked.')).toBe(true);
  });

  it('docks within reach and slower than its limit against the Mothership', () => {
    const w = world();
    expect(w.submit({ type: 'dock', unitIds: ['wf-1'], mothershipId: 'ms-1' })).toEqual({ ok: true });
    let at = 0, rel = 0;
    until(w, 1500, () => {
      const wf = w.unit('wf-1')!;
      if (wf.dockedIn) return true;
      const ms = w.unit('ms-1')!;
      at = d(wf.pos, ms.pos);
      rel = d(wf.vel, ms.vel);
      return false;
    });
    expect(at).toBeLessThanOrEqual(UNIT_STATS.mothership.radius + UNIT_STATS.witness_frame.radius + DOCK.reach + 1);
    expect(rel).toBeLessThan(DOCK.speed + 0.5);
  });
});

describe('the Mothership in Sector 01', () => {
  it('starts with the fleet, undocked, and a saved game with docking replays the same', () => {
    const run = runSession({
      untilTick: 1800,
      commands: [
        { tick: 5, command: { type: 'dock', unitIds: ['anc-1', 'gm-1'], mothershipId: 'ms-1' } },
        { tick: 1200, command: { type: 'undock', unitIds: ['gm-1'] } },
      ],
    });
    expect(run.rejected).toEqual([]);
    const v = buildSnapshot(run.world, 1);
    expect(v.units.find((u) => u.id === 'ms-1')).toMatchObject({ kind: 'mothership', name: 'Mothership' });
    expect(v.units.find((u) => u.id === 'anc-1')!.dockedIn).toBe('ms-1');
    expect(v.units.find((u) => u.id === 'gm-1')!.dockedIn).toBeUndefined();
    const again = replay(JSON.parse(JSON.stringify(run.world.toSave())));
    expect(again.logHash()).toBe(run.world.logHash());
    expect(buildSnapshot(again, 1)).toEqual(v);
  });
});
