// After the step 10 playtest (rules v53): the ride says what it will cost and warns of a partner that
// may not last it (a refusal until step 11e); it steers so a heavy partner's pair holds together and a long ride comes to rest
// near its point; the tow won't put a weight below zero into orbit; and a weighing says when its
// own ships swayed it, or when its sign isn't sure. Measured in the lab's `cross` scenarios.

import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import type { Scenario } from '../src/shared/lab';
import type { Vec3 } from '../src/shared/protocol';
import { scenarioSector, scenarioUniverse } from '../src/sim/scenario';
import type { Universe } from '../src/sim/universe';
import { World } from '../src/sim/world';

const cross = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../lab/scenarios/cross.json'), 'utf8')) as Scenario;

/** The cross scenario with its partner `radius` big, its clock at `life` of 8 minutes, riding to `target` (in the second galaxy unless `local`). */
function crossing(opts: { radius?: number; life?: number; target?: Vec3; local?: boolean } = {}): ReturnType<typeof run> {
  const s = JSON.parse(JSON.stringify(cross)) as Scenario;
  s.anomalies[0].radius = opts.radius ?? 30;
  if (opts.life !== undefined) Object.assign(s.anomalies[0], { life: 480 * opts.life, lifeMax: 480 });
  const ride = s.commands!.find((c) => c.command.type === 'ride')!;
  if (ride.command.type === 'ride') {
    if (opts.target) ride.command.target = opts.target;
    if (opts.local) delete ride.command.galaxy;
  }
  s.commands = s.commands!.filter((c) => c !== ride);
  return run(scenarioUniverse(s), ride);
}
const where = (u: Universe, id: string) => u.worlds().find((w) => w.unit(id) || w.anomaly(id))!;
/** Give the ride at its tick, then run until it is done: what was said, the charge spent riding, whether the pair parted, and the partner's life left. */
function run(u: Universe, ride: { tick: number; command: Parameters<Universe['submit']>[0] }) {
  for (let t = 0; t < ride.tick; t++) u.step();
  const result = u.submit(ride.command);
  let spent = 0, rode = false;
  for (let t = 0; t < 16000 && result.ok; t++) {
    const before = where(u, 'ms-1').unit('ms-1')!.charge ?? 0;
    u.step();
    const o = where(u, 'ms-1').unit('ms-1')!.order;
    if (o?.type === 'ride' && ['riding', 'flipping', 'slowing'].includes(o.phase)) {
      rode = true;
      spent += before - (where(u, 'ms-1').unit('ms-1')!.charge ?? 0);
    } else if (rode || !o) break;
  }
  const said = Number(u.player.events.map((e) => e.text).join(' ').match(/about (\d+)% of its charge/)?.[1] ?? NaN);
  const an = where(u, 'an').anomaly('an')!;
  return { result, said, spent: spent * 100, parted: u.player.events.some((e) => /parted/.test(e.text)), left: an.faded ? 0 : an.life / an.lifeMax, an, world: where(u, 'an') };
}

describe('the ride, honest about its cost (rules v53)', () => {
  it('a crossing’s charge, as the order says it, is about what it spends, and never far short', () => {
    for (const radius of [20, 30, 42]) {
      const r = crossing({ radius });
      expect(r.parted, `r${radius} holds together`).toBe(false);
      expect(r.said, `r${radius}: said ${r.said}%, spent ${r.spent.toFixed(1)}%`).toBeGreaterThanOrEqual(r.spent - 2);
      expect(r.said).toBeLessThanOrEqual(r.spent * 1.2);
    }
  });

  it('warns of a partner that may fade before the pair comes to rest, saying how much of its life the ride takes', () => {
    // Life left is an amount: the ride goes ahead, warned (step 11e).
    const short = crossing({ life: 0.5 });
    expect(short.result).toMatchObject({ ok: true, note: expect.stringMatching(/Anomaly α may fade before the pair comes to rest: the ride would take about \d+% of its life, and it has \d+% left\./) });
    // One it lets go lasts: here with a fifth of its life to spare or so.
    const enough = crossing({ life: 0.8 });
    expect(enough.result).toMatchObject({ ok: true });
    expect((enough.result.ok && enough.result.note) || '').not.toMatch(/may fade/);
    expect(enough.left).toBeGreaterThan(0.05);
    // A short ride inside the galaxy takes far less.
    const local = crossing({ life: 0.5, local: true, target: [2500, -300, 400] });
    expect(local.result).toMatchObject({ ok: true });
    expect((local.result.ok && local.result.note) || '').not.toMatch(/may fade/);
    expect(local.left).toBeGreaterThan(0.05);
  });

  it('a heavy partner’s pair holds together (its place never swings faster than the Mothership can follow)', () => {
    for (const radius of [48, 60, 80]) {
      const r = crossing({ radius, local: true, target: [1800, -300, 400] });
      expect(r.parted, `r${radius} (${r.an.mass.toFixed(0)}) holds together`).toBe(false);
    }
    // Across, a pair as heavy as −450 still arrives: the rim's kick on whichever enters first opens the gap, which then closes.
    const r = crossing({ radius: 48 });
    expect(r.parted).toBe(false);
    expect(r.world.sector.id).toBe('lab-cross-2');
  });

  it('a long crossing comes to rest near its point: it steers back gently while far from rest', () => {
    const r = crossing();
    const goal: Vec3 = [300, 0, 500];
    expect(r.world.sector.id).toBe('lab-cross-2');
    expect(Math.hypot(...r.an.pos.map((x, i) => x - goal[i]))).toBeLessThan(300);
  });
});

describe('the tow and the weighing, saying only what holds (rules v53)', () => {
  const laws = { G: 1, massScale: 0.15, c: 100 };
  const shape = { generator: 'mirrorShape', params: { mirrors: 4, m1: 4, m2: 3, m3: 3, off: 1, omega1: 0.27, omega2: 0.19 } };

  it('won’t tow a sighting weighed below zero into orbit: it would chase what it circles off', () => {
    const w = new World(scenarioSector({ name: 'tow-neg', laws, edge: 1e6, anomalies: [{ id: 'core', ...shape, radius: 60, pos: [0, 0, 0] }, { id: 'neg', ...shape, radius: 24, pos: [700, 0, 0], negative: true }], units: [{ id: 'anc-1', kind: 'anchor', pos: [700, 60, 0] }] }));
    w.step();
    for (const id of ['core', 'neg']) {
      const an = w.anomaly(id)!;
      an.evidence = { ...an.evidence, mass: { value: an.mass, sigma: 1, orbits: 0, observationId: 'o', confidence: 1, grade: 'good', reasons: [] } };
    }
    const r = w.submit({ type: 'tow', unitId: 'anc-1', anomalyId: 'neg', target: [900, 0, 0], orbit: 'core' });
    expect(r.ok).toBe(false);
    expect(!r.ok && r.error).toMatch(/weighs below zero \(by your weighing\): it can't hold an orbit, it would chase Anomaly α off/);
  });

  it('a weighing says how much of the sway came from your own ships', () => {
    // A light sighting weighed with the Mothership close by: most of the other pull is the player's own ship.
    const w = new World(scenarioSector({ name: 'weigh-ships', laws, edge: 1e6, anomalies: [{ id: 'an', ...shape, radius: 24, pos: [0, 0, 0] }], units: [{ id: 'gm-1', kind: 'gravimeter', pos: [0, 0, 80] }, { id: 'ms-1', kind: 'mothership', pos: [0, 0, 200] }] }));
    w.step();
    expect(w.submit({ type: 'weigh', unitId: 'gm-1', anomalyId: 'an' })).toEqual({ ok: true });
    for (let t = 0; t < 4000 && !w.anomaly('an')!.evidence.mass; t++) w.step();
    const reasons = w.anomaly('an')!.evidence.mass!.reasons.join(' | ');
    expect(reasons).toMatch(/other masses pulled or pushed there too \(\d+% of this one's pull, (nearly all of it|\d+% of it) from your own ships\)/);
  });
});
