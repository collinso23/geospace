// Job queues (step 12, Part 2b; design/done/GAME_01_STEP12_UI_PLAN.md): a build, ballast or research given while
// its yard or Research Station works waits its turn, paid and checked again when it starts. Research short
// of points waits; two levels of one upgrade follow each other; one upgrade at two stations is refused; a
// queue holds JOB_LIMIT jobs; a waiting job cancels for nothing; a save mid-queue runs on the same.

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SECTOR_01 } from '../src/content/sector01';
import type { Scenario } from '../src/shared/lab';
import { JOB_LIMIT } from '../src/shared/queue';
import { UPGRADES } from '../src/sim/research';
import { scenarioSector, scenarioUniverse } from '../src/sim/scenario';
import { freezeUniverse, thawUniverse } from '../src/sim/snapshot';
import { buildSnapshot } from '../src/sim/visibility';
import { World } from '../src/sim/world';

const SCENARIO = JSON.parse(readFileSync('lab/scenarios/research.json', 'utf8')) as Scenario;
const run = (w: { step(): void }, ticks: number) => {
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
const fleet1 = UPGRADES.fleet.levels[0], fleet2 = UPGRADES.fleet.levels[1];

describe('research waits its turn at a busy station', () => {
  it('two levels of one upgrade follow each other, each paid when it starts', () => {
    const w = lab();
    const points = w.player.research;
    expect(w.submit({ type: 'research', unitId: 'rs-1', upgrade: 'fleet' }).ok).toBe(true);
    w.step();
    expect(w.submit({ type: 'research', unitId: 'rs-1', upgrade: 'fleet' }).ok).toBe(true);
    expect(w.player.research).toBe(points - fleet1.points);
    expect(buildSnapshot(w, 1).units.find((u) => u.id === 'rs-1')!.jobs).toEqual([{ type: 'research', upgrade: 'fleet', label: UPGRADES.fleet.label, level: 2 }]);
    run(w, fleet1.seconds * 10 + 5);
    expect(w.player.upgrades.fleet).toBe(1);
    expect(w.unit('rs-1')!.researching).toMatchObject({ upgrade: 'fleet', level: 2 });
    expect(w.unit('rs-1')!.jobs).toBeUndefined();
    expect(w.player.research).toBe(points - fleet1.points - fleet2.points);
  });

  it('short of points when its turn comes, it waits (said once), and starts once they come', () => {
    const w = lab();
    w.player.research = fleet1.points;
    expect(w.submit({ type: 'research', unitId: 'rs-1', upgrade: 'fleet' }).ok).toBe(true);
    w.step();
    expect(w.submit({ type: 'research', unitId: 'rs-1', upgrade: 'fleet' }).ok).toBe(true);
    run(w, fleet1.seconds * 10 + 20);
    expect(w.unit('rs-1')!.researching).toBeUndefined();
    expect(w.unit('rs-1')!.jobWaiting).toBe(true);
    expect(buildSnapshot(w, 1).units.find((u) => u.id === 'rs-1')!.jobWaiting).toBe(true);
    expect(said(w, /^Research Station waits for research points: Fleet limit 2 takes \d+, and you have 0\.$/)).toHaveLength(1);
    w.player.research = fleet2.points;
    w.step();
    expect(w.unit('rs-1')!.researching).toMatchObject({ upgrade: 'fleet', level: 2 });
    expect(w.player.research).toBe(0);
  });

  it('one upgrade at one station at a time, at work or waiting', () => {
    const w = lab();
    w.labAddShip({ id: 'rs-2', kind: 'research_station', name: 'Research Station 2', pos: [-400, 0, 0], placed: true });
    expect(w.submit({ type: 'research', unitId: 'rs-1', upgrade: 'maximum' }).ok).toBe(true);
    w.step();
    expect(w.submit({ type: 'research', unitId: 'rs-1', upgrade: 'fleet' }).ok).toBe(true);
    expect(err(w.submit({ type: 'research', unitId: 'rs-2', upgrade: 'fleet' }))).toBe('Fleet limit is already being researched at Research Station');
    expect(err(w.submit({ type: 'research', unitId: 'rs-2', upgrade: 'maximum' }))).toBe('Mothership’s maximum is already being researched at Research Station');
  });

  it(`a queue holds ${JOB_LIMIT} jobs, the one at work included`, () => {
    const w = lab();
    w.player.research = 10_000;
    expect(w.submit({ type: 'research', unitId: 'rs-1', upgrade: 'fleet' }).ok).toBe(true);
    w.step();
    for (const up of ['fleet', 'fleet', 'maximum', 'maximum']) expect(w.submit({ type: 'research', unitId: 'rs-1', upgrade: up }).ok).toBe(true);
    expect(err(w.submit({ type: 'research', unitId: 'rs-1', upgrade: 'anchorCharge' }))).toBe(`Research Station's queue is full: it holds ${JOB_LIMIT} jobs, the one at work included`);
    expect(err(w.submit({ type: 'research', unitId: 'rs-2', upgrade: 'fleet' }))).toMatch(/unknown unit/);
  });

  it('past the last level, counting those queued, it is refused', () => {
    const w = lab();
    w.player.research = 10_000;
    expect(w.submit({ type: 'research', unitId: 'rs-1', upgrade: 'maximum' }).ok).toBe(true);
    w.step();
    expect(w.submit({ type: 'research', unitId: 'rs-1', upgrade: 'maximum' }).ok).toBe(true);
    expect(err(w.submit({ type: 'research', unitId: 'rs-1', upgrade: 'maximum' }))).toBe('Mothership’s maximum is at its last level, counting those queued');
  });

  it('a waiting job cancels for nothing; the one at work cancels as before', () => {
    const w = lab();
    expect(w.submit({ type: 'research', unitId: 'rs-1', upgrade: 'fleet' }).ok).toBe(true);
    w.step();
    expect(w.submit({ type: 'research', unitId: 'rs-1', upgrade: 'maximum' }).ok).toBe(true);
    const points = w.player.research;
    expect(err(w.submit({ type: 'cancelResearch', unitId: 'rs-1', job: 1 }))).toBeNull();
    w.step();
    expect(w.unit('rs-1')!.jobs).toBeUndefined();
    expect(w.player.research).toBe(points);
    expect(said(w, /^Research Station: research Mothership’s maximum 1 taken off its queue\.$/)).toHaveLength(1);
    expect(err(w.submit({ type: 'cancelResearch', unitId: 'rs-1', job: 1 }))).toBe('Research Station has no research 1 waiting');
  });
});

describe('the yard’s queue', () => {
  it('the next build starts when the one at work is done', () => {
    const w = new World(SECTOR_01);
    w.step();
    w.unit('ms-1')!.stores!.heat = 3_000_000;
    expect(w.submit({ type: 'build', unitId: 'ms-1', kind: 'gravimeter' }).ok).toBe(true);
    w.step();
    expect(w.submit({ type: 'build', unitId: 'ms-1', kind: 'flow_probe' }).ok).toBe(true);
    run(w, 400);
    expect(w.unit('gm-2')?.dockedIn).toBe('ms-1');
    expect(w.unit('ms-1')!.yard).toMatchObject({ job: 'ship', kind: 'flow_probe' });
    expect(w.unit('ms-1')!.jobs).toBeUndefined();
  });

  it('a save made mid-queue reads back and runs on the same', () => {
    const a = scenarioUniverse(SCENARIO);
    a.step();
    const w = a.worlds()[0];
    w.player.research = 10_000;
    expect(w.submit({ type: 'research', unitId: 'rs-1', upgrade: 'fleet' }).ok).toBe(true);
    a.step();
    expect(w.submit({ type: 'research', unitId: 'rs-1', upgrade: 'fleet' }).ok).toBe(true);
    expect(w.submit({ type: 'research', unitId: 'rs-1', upgrade: 'maximum' }).ok).toBe(true);
    const b = thawUniverse(freezeUniverse(a));
    run(a, 1500);
    run(b, 1500);
    const sa = a.worlds()[0], sb = b.worlds()[0];
    expect(sb.player.upgrades).toEqual(sa.player.upgrades);
    expect(sb.unit('rs-1')!.researching).toEqual(sa.unit('rs-1')!.researching);
    expect(sb.unit('rs-1')!.jobs).toEqual(sa.unit('rs-1')!.jobs);
    expect(sb.player.research).toBe(sa.player.research);
  });
});
