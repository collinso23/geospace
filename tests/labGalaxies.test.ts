// The force lab with a second galaxy (2026-12-04, after the step 10 playtest): a scenario's `second`
// makes a two-galaxy universe the lab runs whole, so a crossing can be set up and replayed on demand.

import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import type { Scenario } from '../src/shared/lab';
import type { ServerMessage } from '../src/shared/protocol';
import { runLabOp, type LabHost } from '../src/sim/labView';
import { scenarioFromUniverse, scenarioUniverse } from '../src/sim/scenario';
import { Universe } from '../src/sim/universe';
import { UNIVERSE } from '../src/sim/crossingRules';
import { World } from '../src/sim/world';

const cross = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../lab/scenarios/cross.json'), 'utf8')) as Scenario;

/** A lab host as the game's server is one: a universe, one galaxy or two. */
function host(start: World) {
  let u = Universe.single(start);
  const sent: ServerMessage[] = [];
  const h: LabHost = {
    world: () => u.home,
    setWorld: (w) => void (u = Universe.single(w)),
    universe: () => u,
    setUniverse: (x) => void (u = x),
    send: (m) => void sent.push(m),
    restart: () => {},
    snapshot: () => {},
  };
  return { h, sent, u: () => u };
}

describe('the force lab with a second galaxy', () => {
  it('a scenario with `second` runs two galaxies, the second the gap beyond the first’s rim that way', () => {
    const u = scenarioUniverse(cross);
    expect(u.galaxies.map((g) => g.world.sector.id)).toEqual(['lab-cross', 'lab-cross-2']);
    expect(u.galaxies[1].at).toEqual([cross.edge! + UNIVERSE.gap + cross.edge!, 0, 0]);
    // Both always run, and each has its gap.
    expect(u.galaxies.every((g) => g.gap)).toBe(true);
    expect(u.awake(u.galaxies[1].world)).toBe(true);
    // Without `second`, one galaxy, as before.
    const { second: _second, ...one } = cross;
    expect(scenarioUniverse(one).galaxies).toHaveLength(1);
  });

  it('refuses a second galaxy without a rim, or with a body of the first’s id', () => {
    const { edge: _edge, ...noRim } = cross;
    expect(() => scenarioUniverse({ ...noRim, edge: Infinity })).toThrow(/finite edge/);
    const clash = { ...cross, second: { anomalies: [{ ...cross.anomalies[0] }] } };
    expect(() => scenarioUniverse(clash)).toThrow(/an is in both galaxies/);
  });

  it('the lab loads it as a universe and steps it whole; Undo and Save as keep both galaxies', () => {
    const { h, sent, u } = host(new World(scenarioUniverse({ ...cross, second: undefined }).home.sector));
    runLabOp({ type: 'load', scenario: cross }, h);
    expect(u().galaxies).toHaveLength(2);
    const t = u().tick;
    runLabOp({ type: 'step', ticks: 5 }, h);
    expect(u().tick).toBe(t + 5);
    expect(u().galaxies.map((g) => g.world.tick)).toEqual([t + 5, t + 5]);
    runLabOp({ type: 'scenario', purpose: 'save' }, h);
    const saved = sent.find((m) => m.kind === 'labScenario');
    expect(saved?.kind === 'labScenario' && saved.scenario.second?.toward).toEqual([1, 0, 0]);
    // Picked up again, it is the same two galaxies at the same tick.
    const again = scenarioUniverse(scenarioFromUniverse(u()));
    expect(again.galaxies.map((g) => g.world.sector.id)).toEqual(['lab-cross', 'lab-cross-2']);
    expect(again.tick).toBe(u().tick);
    expect(again.galaxies[1].gap!.tick).toBe(u().tick);
  });

  it('a host that runs one galaxy says so, and keeps its world', () => {
    const w = new World(scenarioUniverse({ ...cross, second: undefined }).home.sector);
    const sent: ServerMessage[] = [];
    let replaced = false;
    runLabOp({ type: 'load', scenario: cross }, { world: () => w, setWorld: () => void (replaced = true), send: (m) => void sent.push(m), restart: () => {}, snapshot: () => {} });
    expect(replaced).toBe(false);
    expect(sent.some((m) => m.kind === 'commandResult' && !m.ok && /one galaxy/.test(m.error ?? ''))).toBe(true);
  });
});
