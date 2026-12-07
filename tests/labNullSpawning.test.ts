// Nullspace's spawner (build order step 9a, Part 3; the force lab only): its sightings come and go by
// their own counts, gap and zone, in Nullspace, named apart from ours; Realspace's spawner is left
// exactly as it was; each counts and keeps clear of its own layer only; a push of 0 pauses it; Save
// as and Undo keep how far it had got. The game has its own since step 9b, rare and hidden.

import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { SECTOR_01 } from '../src/content/sector01';
import type { NullspaceSpawn, Scenario, SpawnSettings } from '../src/shared/lab';
import { drawGroup, gameSpawnSettings, lifeOf, nullLifeOf, settingsProblem, SPAWN_LIMITS } from '../src/sim/labSpawn';
import { applyEdit } from '../src/sim/labView';
import { len3 } from '../src/sim/math/vec';
import { forkRng } from '../src/sim/rng';
import { scenarioFromWorld, scenarioSector } from '../src/sim/scenario';
import { World } from '../src/sim/world';

const file = (name: string) => JSON.parse(fs.readFileSync(path.resolve(__dirname, `../lab/scenarios/${name}.json`), 'utf8')) as Scenario;
const run = (w: World, ticks: number, each?: () => void) => {
  for (let i = 0; i < ticks; i++) {
    w.step();
    each?.();
  }
};
function empty(): World {
  const w = new World(scenarioSector(file('empty')));
  w.step();
  return w;
}
/** The game's values, changed, with Nullspace's group as given (undefined: left out). */
const settings = (nullspace: NullspaceSpawn | undefined, change: (s: SpawnSettings) => void = () => {}): SpawnSettings => {
  const { nullspace: _game, ...s } = gameSpawnSettings();
  change(s);
  return nullspace ? { ...s, nullspace } : s;
};
/** Apply settings and switch spawning on, as the lab's panel does. */
const start = (w: World, s: SpawnSettings | null) => {
  expect(applyEdit(w, { kind: 'spawnSettings', settings: s })).toBeNull();
  expect(applyEdit(w, { kind: 'spawning', on: true })).toBeNull();
};
const inNull = (w: World) => w.anomalies.filter((a) => a.def.layer === 'null');
const inReal = (w: World) => w.anomalies.filter((a) => a.def.layer !== 'null');
const alive = (list: World['anomalies']) => list.filter((a) => !a.faded);
/** Places taken (step 11, rules v54): the living less every companion held in a true orbit, so a system counts once. */
const places = (list: World['anomalies']) => alive(list).reduce((n, a) => n - (a.companions ?? 0), alive(list).length);
/** Runs `ticks`, counting Nullspace arrivals that came while its places were already at `most` (none should). */
const arrivalsWhileFull = (w: World, ticks: number, most: number) => {
  let full = 0, before = w.nullSpawnedSoFar;
  run(w, ticks, () => {
    const came = w.nullSpawnedSoFar - before;
    if (came > 0 && places(inNull(w)) - came >= most) full++;
    before = w.nullSpawnedSoFar;
  });
  return full;
};
const NULL_ON: NullspaceSpawn = { on: true, minAlive: 1, maxAlive: 2, spawnEvery: 20, radius: 900 };
/** Nothing to keep apart from and long lives: arrivals come by the schedule alone. */
const loose = (s: SpawnSettings) => Object.assign(s, { separation: 0, clearOfShips: 0, lifetime: 7200, minAlive: 0, maxAlive: 20, startAlive: 3, spawnEvery: 20 });

describe('Nullspace’s spawner', () => {
  it('with its group on, its sightings arrive by its own settings: all in Nullspace, named null-…, within its zone, never more places than its most', () => {
    const w = empty();
    start(w, settings(NULL_ON));
    // A system counts once, and one that breaks up may take more places for a while: no arrival comes then.
    expect(arrivalsWhileFull(w, 3000, NULL_ON.maxAlive)).toBe(0);
    const made = inNull(w);
    expect(made.length).toBeGreaterThanOrEqual(2);
    for (const a of made) {
      expect(a.spawned).toBe(true);
      expect(a.def.id).toMatch(/^null-[0-9a-f]{4}$/);
      expect(len3(a.def.pos)).toBeLessThanOrEqual(NULL_ON.radius);
    }
    expect(w.nullSpawnedSoFar).toBe(made.length);
    // Realspace's own carry no Nullspace mark and keep their names.
    for (const a of inReal(w)) expect(a.def.id).toMatch(/^an-/);
  });

  it('leaves Realspace’s arrivals as they were: the same objects in the same order, and with nothing to keep apart from, at the same places and times', () => {
    const arrivals = (s: SpawnSettings) => {
      const w = empty();
      start(w, s);
      const seen = new Map<string, string>();
      const note = () => {
        for (const a of inReal(w)) if (!seen.has(a.def.id)) seen.set(a.def.id, `${a.def.generator} ${JSON.stringify(a.def.params)} @${w.tick} ${a.def.pos.join(',')}`);
      };
      note();
      run(w, 3000, note);
      expect(inNull(w).length > 0).toBe(!!s.nullspace);
      return [...seen];
    };
    const off = arrivals(settings(undefined, loose));
    expect(off.length).toBeGreaterThan(10);
    expect(arrivals(settings(NULL_ON, loose))).toEqual(off);
    // With the game's spacing and lifetimes, the same objects still come in the same order (where and
    // when depend on the world, which Nullspace's push changes).
    const names = (list: [string, string][]) => list.map(([id, v]) => `${id} ${v.split(' @')[0]}`);
    const game = names(arrivals(settings(undefined)));
    const withNull = names(arrivals(settings({ ...NULL_ON, maxAlive: 4 })));
    const shared = Math.min(game.length, withNull.length);
    expect(shared).toBeGreaterThanOrEqual(5);
    expect(withNull.slice(0, shared)).toEqual(game.slice(0, shared));
  }, 20_000); // about 2.3 s alone (four worlds, 5 minutes each); more while the whole suite runs

  it('counts and keeps clear of its own layer only: neither layer’s sightings fill the other’s places or its count', () => {
    // Kept 5000 apart, a layer has room for one at a time; each layer still gets its first.
    const w = empty();
    start(w, settings({ ...NULL_ON, minAlive: 1, maxAlive: 3 }, (s) => Object.assign(s, { separation: 5000, startAlive: 1, minAlive: 1, maxAlive: 3 })));
    expect(alive(inReal(w)).length).toBe(1);
    expect(alive(inNull(w)).length).toBe(1);
    run(w, 1200);
    expect(alive(inReal(w)).length).toBe(1);
    expect(alive(inNull(w)).length).toBe(1);

    // Realspace at its most (1) with two in Nullspace: take Realspace's out, and another comes.
    const v = empty();
    start(v, settings({ ...NULL_ON, minAlive: 2, maxAlive: 2 }, (s) => Object.assign(s, { separation: 0, startAlive: 1, minAlive: 1, maxAlive: 1 })));
    expect(alive(inReal(v)).length).toBe(1);
    expect(alive(inNull(v)).length).toBe(2);
    v.labRemove(alive(inReal(v)).map((a) => a.def.id));
    // Two kept 0 apart may fall into orbit, a system taking one place: Nullspace gains one only then.
    expect(arrivalsWhileFull(v, 400, 2)).toBe(0);
    expect(alive(inReal(v)).length).toBe(1);
  });

  it('is paused by a push of 0 between the layers (Laws › Nullspace unticked) while Realspace’s runs on, and goes on with a push again', () => {
    const w = empty();
    start(w, settings({ ...NULL_ON, minAlive: 1, maxAlive: 8, spawnEvery: 10 }, (s) => Object.assign(s, { maxAlive: 20, spawnEvery: 15 })));
    run(w, 300);
    const nulls = inNull(w).length, reals = inReal(w).length;
    expect(nulls).toBeGreaterThan(1);
    w.labSetLaws({ ...w.laws, cross: 0 });
    run(w, 1200);
    expect(inNull(w).length).toBe(nulls);
    expect(inReal(w).length).toBeGreaterThan(reals);
    w.labSetLaws({ ...w.laws, cross: -1 });
    run(w, 1200);
    expect(inNull(w).length).toBeGreaterThan(nulls);
  });

  it('saved and picked up again: the same Nullspace sightings, its count kept, no fresh top-up, no id repeated, and it carries on', () => {
    const a = empty();
    start(a, settings({ ...NULL_ON, minAlive: 2, maxAlive: 4, spawnEvery: 30 }));
    run(a, 1500);
    const saved = scenarioFromWorld(a);
    expect(saved.nullSpawnedSoFar).toBe(a.nullSpawnedSoFar);
    expect(saved.nullSpawnedSoFar).toBeGreaterThan(2);
    const b = new World(scenarioSector(JSON.parse(JSON.stringify(saved)) as Scenario));
    b.labFindAll();
    const ids = (w: World) => alive(inNull(w)).map((x) => x.def.id);
    expect(ids(b)).toEqual(ids(a));
    expect(b.nullSpawnedSoFar).toBe(a.nullSpawnedSoFar);
    // Long enough for one to fade and the next to come (heavy ones last longer: build order step 10a).
    run(b, 6000);
    expect(b.nullSpawnedSoFar).toBeGreaterThan(a.nullSpawnedSoFar);
    const all = b.anomalies.map((x) => x.def.id);
    expect(new Set(all).size).toBe(all.length);
  });

  it('saved with a full house, before and after a change of settings, carries on exactly', () => {
    // When every spawner is at its most, nothing waits on a gap, so the world picked up again matches.
    const a = empty();
    start(a, settings({ ...NULL_ON, minAlive: 2, maxAlive: 3, spawnEvery: 15 }, (s) => Object.assign(s, { maxAlive: 6, spawnEvery: 30 })));
    run(a, 1200);
    expect(applyEdit(a, { kind: 'spawnSettings', settings: settings({ ...NULL_ON, minAlive: 3, maxAlive: 4, spawnEvery: 15 }, (s) => Object.assign(s, { maxAlive: 9, spawnEvery: 15, separation: 150 })) })).toBeNull();
    run(a, 1200);
    const saved = scenarioFromWorld(a);
    expect(saved.nullSpawnDrawn).toBe(a.nullSpawnDrawn);
    const b = new World(scenarioSector(JSON.parse(JSON.stringify(saved)) as Scenario));
    b.labFindAll();
    run(a, 2000);
    run(b, 2000);
    const picture = (w: World) => alive(w.anomalies).map((x) => ({ id: x.def.id, layer: x.def.layer, params: x.def.params, pos: x.pos, life: x.life }));
    expect(picture(b)).toEqual(picture(a));
    const ids = a.anomalies.map((x) => x.def.id);
    expect(new Set(ids).size).toBe(ids.length);
  }, 20_000); // about 1.6 s alone; more while the whole suite runs

  it('saved short of its most, waiting on a gap, carries on exactly: the same arrivals at the same ticks, in both layers', () => {
    // Fixed 2026-11-25: Save as and Undo keep each spawner's timing (Scenario.spawnDue, nullSpawnDue).
    // Before, a world picked up again topped up to its starting few at once and worked its next
    // arrival out afresh, a full gap later.
    const a = empty();
    start(a, settings({ ...NULL_ON, minAlive: 1, maxAlive: 5, spawnEvery: 40 }, (s) => Object.assign(s, { lifetime: 120, startAlive: 3, minAlive: 1, maxAlive: 6, spawnEvery: 45 })));
    run(a, 1700);
    // Short of its most in both layers, so each is waiting on a gap.
    expect(alive(inReal(a)).length).toBeLessThan(6);
    expect(alive(inNull(a)).length).toBeLessThan(5);
    const saved = scenarioFromWorld(a);
    expect(saved.spawnDue!.next).toBeGreaterThan(a.tick);
    expect(saved.nullSpawnDue!.next).toBeGreaterThan(a.tick);
    const b = new World(scenarioSector(JSON.parse(JSON.stringify(saved)) as Scenario));
    b.labFindAll();
    const from = a.tick;
    run(a, 3000);
    run(b, 3000);
    const arrivals = (w: World) => w.anomalies.filter((x) => x.born > from).map((x) => `${x.def.id} ${x.def.layer ?? ''} @${x.born} ${x.def.pos.join(',')}`);
    expect(arrivals(a).length).toBeGreaterThan(4);
    expect(arrivals(b)).toEqual(arrivals(a));
    const picture = (w: World) => alive(w.anomalies).map((x) => ({ id: x.def.id, pos: x.pos, life: x.life }));
    expect(picture(b)).toEqual(picture(a));
  }, 20_000); // about 1.5 s alone; more while the whole suite runs

  it('saved while a sighting waits for somewhere clear: the same one appears when room opens, at the same tick', () => {
    // Kept 5000 apart, one fits at a time in each layer: the next is drawn when due and waits until the
    // first fades. Nothing about the waiting one is saved: its source isn't counted past it, so the
    // world picked up again draws it again first.
    const a = empty();
    start(a, settings({ ...NULL_ON, minAlive: 1, maxAlive: 2, spawnEvery: 10 }, (s) => Object.assign(s, { separation: 5000, lifetime: 60, lifeSpread: 0, startAlive: 1, minAlive: 1, maxAlive: 2, spawnEvery: 10 })));
    run(a, 300); // 30 s: the second was due at about 10 s, and waits for the first to fade at 60 s
    expect(alive(inReal(a))).toHaveLength(1);
    const b = new World(scenarioSector(JSON.parse(JSON.stringify(scenarioFromWorld(a))) as Scenario));
    b.labFindAll();
    const from = a.tick;
    run(a, 1200);
    run(b, 1200);
    const arrivals = (w: World) => w.anomalies.filter((x) => x.born > from).map((x) => `${x.def.id} ${x.def.generator} ${x.def.layer ?? ''} @${x.born}`);
    expect(arrivals(a).length).toBeGreaterThanOrEqual(2);
    expect(arrivals(b)).toEqual(arrivals(a));
  });

  it('the game’s values carry the game’s own Nullspace spawner (step 9b), and a game world runs it: none at first, then one at a time', () => {
    expect(gameSpawnSettings().nullspace).toEqual({ on: true, minAlive: 0, maxAlive: 1, spawnEvery: 600, radius: SECTOR_01.radius });
    const life = nullLifeOf(gameSpawnSettings())!;
    const game = SECTOR_01.nullLife!;
    for (const k of ['startAlive', 'minAlive', 'maxAlive', 'spawnEvery', 'lifetime', 'arrival', 'clearOfShips', 'separation'] as const) expect(life[k]).toEqual(game[k]);
    // With the group left out, nothing arrives in Nullspace.
    const w = empty();
    start(w, settings(undefined));
    run(w, 3000);
    expect(inNull(w)).toHaveLength(0);
    // A game world: none at the start; then, hurried (a gap of 30 s in place of 10 minutes), never more than one alive.
    expect(inNull(new World(SECTOR_01, 'nullspace-in-game'))).toHaveLength(0);
    const g = new World({ ...SECTOR_01, nullLife: { ...SECTOR_01.nullLife!, spawnEvery: 30 } }, 'nullspace-in-game');
    let most = 0;
    run(g, 3000, () => (most = Math.max(most, alive(inNull(g)).length)));
    expect(g.nullSpawnedSoFar).toBeGreaterThan(0);
    expect(most).toBe(1);
    // Its group off: the life is null, and the Realspace life is unchanged.
    expect(nullLifeOf(settings({ ...NULL_ON, on: false }))).toBeNull();
    // Never a negative weight in Nullspace (build order step 10a, Part 4).
    const { negative: _negative, ...real } = lifeOf(settings(NULL_ON));
    expect(nullLifeOf(settings(NULL_ON))).toEqual({ ...real, startAlive: 1, minAlive: 1, maxAlive: 2, spawnEvery: 20, zone: 900 });
    expect(nullLifeOf(gameSpawnSettings())!.negative).toBeUndefined();
  });

  it('refuses Nullspace settings it can’t run, and says why; Draw at random stays within the limits, repeats, and leaves the on box alone', () => {
    const edge = 3500;
    const bad = (n: Partial<NullspaceSpawn>) => settingsProblem(settings({ ...NULL_ON, ...n }), 100, edge);
    expect(bad({})).toBeNull();
    expect(bad({ maxAlive: 0 })).toMatch(/Nullspace’s most alive must be from 1 to 20/);
    expect(bad({ minAlive: 3, maxAlive: 2 })).toMatch(/Nullspace’s fewest alive can’t be more than its most alive/);
    expect(bad({ spawnEvery: 2 })).toMatch(/Nullspace’s gap must be from 5/);
    expect(bad({ radius: 4000 })).toMatch(/Nullspace’s spawn zone can’t reach past the edge \(3500\)/);
    expect(bad({ minAlive: 1.5 })).toMatch(/Nullspace’s fewest alive must be a whole number/);
    expect(settingsProblem({ ...settings(undefined), nullspace: { ...NULL_ON, on: 'yes' as unknown as boolean } }, 100, edge)).toMatch(/on or off/);
    const w = empty();
    expect(applyEdit(w, { kind: 'spawnSettings', settings: settings({ ...NULL_ON, radius: 9000 }) })).toMatch(/past the edge/);

    for (let k = 0; k < 40; k++) {
      const s = drawGroup('nullspace', settings({ ...NULL_ON, on: false }), forkRng('lab-spawn', String(k)), 100, edge);
      const n = s.nullspace!;
      expect(n.on).toBe(false);
      expect(settingsProblem(s, 100, edge)).toBeNull();
      expect(n.maxAlive).toBeGreaterThanOrEqual(SPAWN_LIMITS.maxAlive.draw[0]);
      expect(n.radius).toBeLessThanOrEqual(edge);
    }
    const once = drawGroup('nullspace', settings(NULL_ON), forkRng('lab-spawn', '7'), 100, edge);
    expect(drawGroup('nullspace', settings(NULL_ON), forkRng('lab-spawn', '7'), 100, edge)).toEqual(once);
    expect(once.nullspace!.on).toBe(true);
  });
});
