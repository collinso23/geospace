// Order queues (step 11's playtest, Part 6): an order with `queue` goes to the end of each named ship's
// queue and starts once the ship has nothing left to do, checked again then (impossible by then, it is
// skipped with a line); without it, an order replaces what the ship does and clears its queue, as stop
// does. A docked or launching ship's queue waits; a crossing ride isn't queued; a save made mid-queue
// reads back and runs on the same.

import { describe, expect, it } from 'vitest';
import type { Command, Vec3 } from '../src/shared/protocol';
import { scenarioSector } from '../src/sim/scenario';
import { freezeUniverse, thawUniverse } from '../src/sim/snapshot';
import { Universe } from '../src/sim/universe';
import { buildSnapshot } from '../src/sim/visibility';
import { World } from '../src/sim/world';
import { QUEUE_LIMIT } from '../src/shared/queue';

const laws = { G: 1, massScale: 0.15, c: 100 };
const tess = { generator: 'mirrorShape', params: { mirrors: 4, m1: 4, m2: 3, m3: 3, off: 1, omega1: 0.27, omega2: 0.19 }, radius: 24 };
const d = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

function world(): World {
  const w = new World(
    scenarioSector({
      name: 'queue',
      laws,
      edge: 1e6,
      anomalies: [{ id: 'an', ...tess, pos: [600, 0, 0] }],
      units: [
        { id: 'ms-1', kind: 'mothership', pos: [-400, 0, 0] },
        { id: 'gm-1', kind: 'gravimeter', pos: [0, 0, 0] },
        { id: 'wf-1', kind: 'witness_frame', pos: [0, 0, 60] },
      ],
    }),
  );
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
const move = (target: Vec3, queue?: boolean): Command => ({ type: 'move', unitIds: ['gm-1'], target, ...(queue ? { queue: true } : {}) });

describe('order queues', () => {
  it('a queued order waits its turn, starts when the one before ends, and the view shows the queue', () => {
    const w = world();
    // With nothing to do, a queued order starts at once.
    expect(w.submit(move([200, 0, 0], true))).toEqual({ ok: true });
    w.step();
    expect(w.unit('gm-1')!.order).toMatchObject({ type: 'move', target: [200, 0, 0] });
    // Busy, the next ones queue, and say where they are.
    expect(w.submit(move([200, 200, 0], true))).toEqual({ ok: true, note: "Queued: move, Gravimeter's first in the queue; checked again when it starts." });
    expect(w.submit({ type: 'weigh', unitId: 'gm-1', anomalyId: 'an', queue: true })).toEqual({ ok: true, note: `Queued: weigh ${w.anomaly('an')!.designation}, Gravimeter's second in the queue; checked again when it starts.` });
    w.step();
    expect(buildSnapshot(w, 1).units.find((u) => u.id === 'gm-1')!.queue).toEqual([
      { type: 'move', target: [200, 200, 0] },
      { type: 'weigh', anomalyId: 'an' },
    ]);
    until(w, 2000, () => (w.unit('gm-1')!.order as { target?: Vec3 } | null)?.target?.[1] === 200);
    expect(d(w.unit('gm-1')!.pos, [200, 0, 0])).toBeLessThan(10);
    until(w, 2000, () => w.unit('gm-1')!.order?.type === 'weigh');
    expect(d(w.unit('gm-1')!.pos, [200, 200, 0])).toBeLessThan(10);
    expect(w.unit('gm-1')!.queue).toBeUndefined();
  });

  it('an order without queue replaces what the ship does and clears its queue; so does stop', () => {
    const w = world();
    w.submit(move([300, 0, 0]));
    w.submit(move([300, 300, 0], true));
    w.submit(move([0, 300, 0], true));
    expect(w.unit('gm-1')!.queue).toHaveLength(2);
    w.submit(move([-100, 0, 0]));
    expect(w.unit('gm-1')!.queue).toBeUndefined();
    w.step();
    expect(w.unit('gm-1')!.order).toMatchObject({ target: [-100, 0, 0] });
    w.submit(move([-100, 300, 0], true));
    w.submit({ type: 'stop', unitIds: ['gm-1'] });
    expect(w.unit('gm-1')!.queue).toBeUndefined();
  });

  it('impossible by the time it starts, a queued order is skipped with a line, and the next starts', () => {
    const w = world();
    w.submit(move([300, 0, 0]));
    w.submit({ type: 'weigh', unitId: 'gm-1', anomalyId: 'an', queue: true });
    w.submit(move([300, 300, 0], true));
    w.step();
    // The sighting fades before its turn.
    const an = w.anomaly('an')!;
    an.life = 0;
    until(w, 2000, () => (w.unit('gm-1')!.order as { target?: Vec3 } | null)?.target?.[1] === 300);
    expect(w.events.some((e) => new RegExp(`^Gravimeter: skipped a queued order, weigh ${an.designation}: ${an.designation} has faded\\.$`).test(e.text))).toBe(true);
    expect(w.unit('gm-1')!.order).toMatchObject({ type: 'move', target: [300, 300, 0] });
  });

  it('behind an order that never ends by itself, the note says it waits until that one is stopped', () => {
    const w = world();
    w.submit({ type: 'follow', unitIds: ['gm-1'], targetId: 'wf-1' });
    w.step();
    expect(w.submit(move([300, 0, 0], true))).toMatchObject({ ok: true, note: expect.stringMatching(/Gravimeter follows until stopped, so the queue waits until then\.$/) });
  });

  it('a docked ship’s queue waits until it is out and clear; orders that act at once can’t be queued', () => {
    const w = world();
    w.submit({ type: 'dock', unitIds: ['gm-1'], mothershipId: 'ms-1' });
    until(w, 3000, () => !!w.unit('gm-1')!.dockedIn);
    // Docked, a queued order is accepted (it waits), where a plain one is refused.
    expect(w.submit(move([-400, 300, 0]))).toMatchObject({ ok: false, error: expect.stringMatching(/is docked in Mothership: undock it first/) });
    expect(w.submit(move([-400, 300, 0], true))).toMatchObject({ ok: true });
    until(w, 100, () => false);
    expect(w.unit('gm-1')!.dockedIn).toBe('ms-1');
    expect(w.unit('gm-1')!.queue).toHaveLength(1);
    w.submit({ type: 'undock', unitIds: ['gm-1'] });
    until(w, 3000, () => !w.unit('gm-1')!.order && !w.unit('gm-1')!.queue && !w.unit('gm-1')!.launch);
    expect(d(w.unit('gm-1')!.pos, [-400, 300, 0])).toBeLessThan(10);
    expect(w.submit({ type: 'build', unitId: 'ms-1', kind: 'gravimeter', queue: true } as unknown as Command)).toMatchObject({ ok: false, error: expect.stringMatching(/^build can't be queued/) });
  });

  it('a crossing ride isn’t queued', () => {
    const galaxy = (id: string, name: string, anomalies: Parameters<typeof scenarioSector>[0]['anomalies'], units: Parameters<typeof scenarioSector>[0]['units']) => ({ ...scenarioSector({ name, laws, edge: 3500, anomalies, units }), id, name, ...(id === 'g2' ? { idPrefix: 'g2-' } : {}) });
    const u = Universe.of([galaxy('g1', 'one', [{ id: 'an', ...tess, pos: [0, 0, 0], negative: true }], [{ id: 'ms-1', kind: 'mothership', pos: [-150, 0, 40] }]), galaxy('g2', 'two', [], [])], 'q', { toward: [1, 0, 0] });
    u.step();
    const an = u.galaxies[0].world.anomaly('an')!;
    an.evidence = { ...an.evidence, mass: { value: an.mass, sigma: 5, orbits: 0, observationId: 'o', confidence: 1, grade: 'good', reasons: [] } };
    expect(u.submit({ type: 'ride', unitId: 'ms-1', anomalyId: 'an', target: [0, 0, 0], galaxy: 'g2', queue: true })).toEqual({ ok: false, error: "a crossing ride can't be queued: its route is worked out when it is given, so give it when the Mothership is ready" });
  });

  it('a save made mid-queue reads back and runs on the same', () => {
    const galaxy = scenarioSector({ name: 'q', laws, edge: 1e6, anomalies: [{ id: 'an', ...tess, pos: [600, 0, 0] }], units: [{ id: 'gm-1', kind: 'gravimeter', pos: [0, 0, 0] }] });
    const a = Universe.of([galaxy], 'q');
    a.step();
    a.submit(move([300, 0, 0]));
    a.submit(move([300, 300, 0], true));
    a.submit({ type: 'weigh', unitId: 'gm-1', anomalyId: 'an', queue: true });
    for (let t = 0; t < 20; t++) a.step();
    const b = thawUniverse(freezeUniverse(a));
    for (let t = 0; t < 1500; t++) {
      a.step();
      b.step();
    }
    expect(b.logHash()).toBe(a.logHash());
    expect(b.galaxies[0].world.unit('gm-1')!.pos).toEqual(a.galaxies[0].world.unit('gm-1')!.pos);
  });
});

describe('limits on queues (step 12)', () => {
  it(`a ship's queue holds ${QUEUE_LIMIT} orders; the next is refused`, () => {
    const w = world();
    expect(w.submit({ type: 'move', unitIds: ['gm-1'], target: [0, 0, 5000] }).ok).toBe(true);
    w.step();
    for (let i = 0; i < QUEUE_LIMIT; i++) expect(w.submit({ type: 'move', queue: true, unitIds: ['gm-1'], target: [i * 10, 0, 0] }).ok).toBe(true);
    const r = w.submit({ type: 'move', queue: true, unitIds: ['gm-1'], target: [0, 0, 0] });
    expect(r.ok).toBe(false);
    expect(!r.ok && r.error).toMatch(/queue is full/);
    expect(w.unit('gm-1')!.queue).toHaveLength(QUEUE_LIMIT);
  });

  it('a structure flies once: a move queued after its flight is refused when given, a new one still redirects it', () => {
    const w = new World(scenarioSector({ name: 'flown-once', laws, edge: 1e6, anomalies: [], units: [{ id: 'lb-1', kind: 'listening_buoy', pos: [0, 0, 0] }] }));
    w.step();
    expect(w.submit({ type: 'move', unitIds: ['lb-1'], target: [200, 0, 0] }).ok).toBe(true);
    w.step();
    const r = w.submit({ type: 'move', queue: true, unitIds: ['lb-1'], target: [200, 200, 0] });
    expect(r.ok).toBe(false);
    expect(!r.ok && r.error).toMatch(/flies once/);
    expect(w.submit({ type: 'move', unitIds: ['lb-1'], target: [0, 200, 0] }).ok).toBe(true);
  });
});
