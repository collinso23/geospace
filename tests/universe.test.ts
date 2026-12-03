// Two galaxies on one clock (build order step 10c, Part 2). Each galaxy is its own World; the
// universe runs them on one clock, a galaxy with none of the player's units sleeping and catching up
// exactly when it wakes; the player's record (readings, events, the logbook, designations) is one
// across galaxies; orders go to the galaxy holding the unit they name. Galaxy 2 is Sector 01's rules
// and recipe from its own seed, its ids its own, 30,000 beyond Sector 01's rim.

import { describe, expect, it } from 'vitest';
import { GALAXY_02, SECTOR_01 } from '../src/content/sector01';
import type { Vec3 } from '../src/shared/protocol';
import { scenarioSector } from '../src/sim/scenario';
import { replayUniverse, runSession, universeFor } from '../src/sim/session';
import { UNIVERSE, Universe } from '../src/sim/universe';
import { buildUniverseSnapshot } from '../src/sim/visibility';
import { World } from '../src/sim/world';

const laws = { G: 1, massScale: 0.15, c: 100 };
const tess = { generator: 'mirrorShape', params: { mirrors: 4, m1: 4, m2: 3, m3: 3, off: 1, omega1: 0.27, omega2: 0.19 }, radius: 24 };

describe('two galaxies on one clock', () => {
  it('the game has a second galaxy from its seed, 30,000 beyond the first rim, the same every time', () => {
    const u = universeFor(SECTOR_01);
    expect(u.galaxies.map((g) => g.world.sector.id)).toEqual(['sector-01', 'galaxy-02']);
    const far = Math.hypot(...u.galaxies[1].at);
    expect(far).toBeCloseTo(3500 + UNIVERSE.gap + 3500, 6);
    expect(universeFor(SECTOR_01).galaxies[1].at).toEqual(u.galaxies[1].at);
    expect(u.galaxies[1].at).not.toEqual(universeFor(SECTOR_01, 'another seed').galaxies[1].at);
    expect(u.galaxies[1].world.units).toEqual([]);
  });

  it('a galaxy with none of the player’s units sleeps, and catching up runs it exactly as live', () => {
    const u = universeFor(SECTOR_01);
    for (let t = 0; t < 1200; t++) u.step();
    const g2 = u.galaxies[1].world;
    expect(u.home.tick).toBe(1200);
    expect(g2.tick).toBe(0);
    u.catchUp(g2);
    expect(g2.tick).toBe(1200);
    // The same as galaxy 2 run straight through on its own, from its seed.
    const alone = new World(GALAXY_02, 'geometrica-p2/galaxy-02');
    for (let t = 0; t < 1200; t++) alone.step();
    const bodies = (w: World) => w.anomalies.map((a) => ({ id: a.def.id, pos: a.pos }));
    expect(bodies(g2)).toEqual(bodies(alone));
    expect(g2.anomalies.length).toBeGreaterThan(0);
    expect(g2.anomalies.every((a) => a.def.id.startsWith('g2-'))).toBe(true);
    // Its own sightings, not Sector 01's.
    expect(g2.anomalies.map((a) => a.def.generator + a.def.pos.join())).not.toEqual(u.home.anomalies.slice(0, g2.anomalies.length).map((a) => a.def.generator + a.def.pos.join()));
  });

  it('keeps one record of the player’s across galaxies, and sends each order to its unit’s galaxy', () => {
    const galaxy = (id: string, prefix: string, at: Vec3) => ({
      ...scenarioSector({ name: id, laws, edge: 1e6, finding: 'game', anomalies: [{ id: `${prefix}an`, ...tess, pos: at }], units: [{ id: `${prefix}wf`, kind: 'witness_frame', pos: [0, 0, 0] }] }),
      id,
      idPrefix: prefix,
    });
    const u = Universe.of([galaxy('ga', 'a-', [200, 0, 0]), galaxy('gb', 'b-', [0, 0, 300])], 'two', { sleep: false });
    const [a, b] = u.galaxies.map((g) => g.world);
    expect(a.events).toBe(b.events);
    expect(a.logbook).toBe(b.logbook);
    for (let t = 0; t < 5; t++) u.step();
    // One count of what has been found: galaxy a's is α, galaxy b's β.
    expect(a.anomaly('a-an')!.designation).toBe('Anomaly α');
    expect(b.anomaly('b-an')!.designation).toBe('Anomaly β');
    const found = a.events.filter((e) => e.type === 'anomaly_detected');
    expect(found.map((e) => e.galaxy)).toEqual(['ga', 'gb']);
    // An order goes to the galaxy holding its unit.
    expect(u.submit({ type: 'move', unitIds: ['b-wf'], target: [0, 50, 0] })).toEqual({ ok: true });
    for (let t = 0; t < 100; t++) u.step();
    expect(b.unit('b-wf')!.pos[1]).toBeGreaterThan(10);
    expect(a.unit('a-wf')!.pos[1]).toBe(0);
    // The snapshot carries both galaxies' ships and sightings, each saying its galaxy.
    const s = buildUniverseSnapshot(u, 1);
    expect(s.units.map((x) => [x.id, x.galaxy])).toEqual([['a-wf', 'ga'], ['b-wf', 'gb']]);
    expect(s.anomalies.map((x) => [x.id, x.galaxy])).toEqual([['a-an', 'ga'], ['b-an', 'gb']]);
  });

  it('a saved game replays the same, galaxies and all', () => {
    const run = runSession({ untilTick: 900, commands: [{ tick: 5, command: { type: 'move', unitIds: ['wf-1'], target: [0, 0, 200] } }] });
    expect(run.universe.galaxies).toHaveLength(2);
    expect(run.rejected).toEqual([]);
    const again = replayUniverse(JSON.parse(JSON.stringify(run.universe.toSave())));
    expect(again.tick).toBe(900);
    expect(again.logHash()).toBe(run.universe.logHash());
    expect(buildUniverseSnapshot(again, 1)).toEqual(buildUniverseSnapshot(run.universe, 1));
    expect(buildUniverseSnapshot(again, 1).units.every((x) => x.galaxy === 'sector-01')).toBe(true);
  });
});
