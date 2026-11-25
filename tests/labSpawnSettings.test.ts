// The force lab's spawn settings (build order step 8b): how many, how often, where, how long and
// what the lab's spawner makes. With the game's values it spawns exactly as the game does; anything
// else is the lab's own, checked, saved and picked up again exactly.

import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { SECTOR_01 } from '../src/content/sector01';
import type { Scenario, SpawnSettings } from '../src/shared/lab';
import { len3 } from '../src/sim/math/vec';
import { clockRate } from '../src/sim/lifecycle';
import { drawGroup, gameSpawnSettings, lifeOf, settingsProblem, SPAWN_LIMITS } from '../src/sim/labSpawn';
import { applyEdit } from '../src/sim/labView';
import { drawNumbers } from '../src/sim/recipe';
import { forkRng } from '../src/sim/rng';
import { scenarioFromWorld, scenarioSector } from '../src/sim/scenario';
import { World } from '../src/sim/world';

const file = (name: string) => JSON.parse(fs.readFileSync(path.resolve(__dirname, `../lab/scenarios/${name}.json`), 'utf8')) as Scenario;
const run = (w: World, ticks: number) => {
  for (let i = 0; i < ticks; i++) w.step();
};
function empty(): World {
  const w = new World(scenarioSector(file('empty')));
  w.step();
  return w;
}
const spawned = (w: World) => w.anomalies.filter((a) => a.spawned);
const alive = (w: World) => spawned(w).filter((a) => !a.faded);
/** The game's values with some changed. */
const settings = (change: (s: SpawnSettings) => void): SpawnSettings => {
  const s = gameSpawnSettings();
  change(s);
  return s;
};
/** Apply settings and switch spawning on, as the lab's panel does. */
const start = (w: World, s: SpawnSettings | null) => {
  expect(applyEdit(w, { kind: 'spawnSettings', settings: s })).toBeNull();
  expect(applyEdit(w, { kind: 'spawning', on: true })).toBeNull();
};
const picture = (w: World) => w.anomalies.map((a) => ({ id: a.def.id, generator: a.def.generator, params: a.def.params, pos: a.pos, life: a.life }));

describe('the lab’s spawn settings', () => {
  it('with the game’s values, the lab spawns exactly as the game’s own settings do', () => {
    const a = empty(), b = empty();
    a.labSetSpawning(SECTOR_01.life!);
    start(b, gameSpawnSettings());
    run(a, 3000);
    run(b, 3000);
    expect(spawned(a).length).toBeGreaterThan(3);
    expect(picture(b)).toEqual(picture(a));
    // Their clock factors are the game's too.
    expect(clockRate(2, true, { witness: 0.85, anchor: 0.4, floor: 0.25 })).toBe(clockRate(2, true));
  });

  it('most alive 8 with sightings due every 20 s fills to 8, and never more', () => {
    const w = empty();
    start(w, settings((s) => Object.assign(s, { maxAlive: 8, minAlive: 8, spawnEvery: 20, separation: 100 })));
    let most = 0;
    for (let i = 0; i < 2400; i++) {
      w.step();
      most = Math.max(most, alive(w).length);
    }
    expect(most).toBe(8);
  });

  it('only the ring of 5 on: only rings of 5 come', () => {
    const w = empty();
    start(w, settings((s) => s.recipe.forEach((e) => (e.on = e.label === 'Lorenz-96 ring of 5'))));
    run(w, 3000);
    expect(spawned(w).length).toBeGreaterThan(3);
    expect(spawned(w).every((a) => a.def.generator === 'ringFlow' && a.def.params.N === 5)).toBe(true);
  });

  it('the opening off: picks are by weight from the first; on, every entry comes once first', () => {
    const only5 = (s: SpawnSettings) => s.recipe.forEach((e) => (e.weight = e.label === 'Lorenz-96 ring of 5' ? 1 : 0));
    const off = empty(), on = empty();
    start(off, settings((s) => (only5(s), Object.assign(s, { opening: false, maxAlive: 20, minAlive: 20, spawnEvery: 10, separation: 50 }))));
    start(on, settings((s) => (only5(s), Object.assign(s, { maxAlive: 20, minAlive: 20, spawnEvery: 10, separation: 50 }))));
    run(off, 1500);
    run(on, 1500);
    expect(spawned(off).every((a) => a.def.generator === 'ringFlow' && a.def.params.N === 5)).toBe(true);
    expect(new Set(spawned(on).slice(0, 14).map((a) => a.def.identity)).size).toBe(14);
  });

  it('the check off: each object keeps its first numbers', () => {
    const w = empty();
    const s = settings((x) => {
      x.recipe.forEach((e) => (e.on = e.label === 'triad flow, chaotic, 4D'));
      x.check = false;
    });
    start(w, s);
    const entry = lifeOf(s).recipe[0];
    expect(spawned(w)[0].def.params).toEqual(drawNumbers(entry, forkRng(w.seed, 'object/0')));
  });

  it('a spawn seed changes the sightings; the same seed repeats them', () => {
    const [a, b, c] = [empty(), empty(), empty()];
    start(a, settings((s) => (s.seed = 'other')));
    start(b, settings((s) => (s.seed = 'other')));
    start(c, null);
    for (const w of [a, b, c]) run(w, 1500);
    expect(picture(b)).toEqual(picture(a));
    expect(picture(c).map((x) => x.id)).not.toEqual(picture(a).map((x) => x.id));
  });

  it('arrival speed and lifetime are the ones set, and the clock factors slow every watched sighting', () => {
    const w = empty();
    start(w, settings((s) => Object.assign(s, { arrival: [5, 5], lifetime: 100, lifeSpread: 0, lifeWeight: 0, witness: 0.5 })));
    const first = alive(w);
    for (const a of first) {
      expect(len3(a.vel)).toBeCloseTo(5, 2);
      expect(a.lifeMax).toBe(100);
    }
    expect(clockRate(1, false, { witness: 0.5, anchor: 0.4, floor: 0.25 })).toBe(0.5);
    // A Witness Frame scanning one: its clock runs at the lab's 0.5, not the game's 0.85.
    const target = first[0];
    applyEdit(w, { kind: 'add', ships: [{ id: 'wf-t', kind: 'witness_frame', pos: [target.pos[0], target.pos[1] + target.def.radius + 60, target.pos[2]] }] });
    expect(w.submit({ type: 'scan', unitId: 'wf-t', anomalyId: target.def.id, depth: 'quick' }).ok).toBe(true);
    for (let i = 0; i < 400 && target.rate === 1; i++) w.step();
    expect(target.rate).toBe(0.5);
  });

  it('refuses settings it can’t run, and says why', () => {
    const w = empty();
    const refuse = (change: (s: SpawnSettings) => void) => applyEdit(w, { kind: 'spawnSettings', settings: settings(change) });
    expect(refuse((s) => Object.assign(s, { minAlive: 6, maxAlive: 4 }))).toMatch(/fewest alive can’t be more than most alive/);
    expect(refuse((s) => s.recipe.forEach((e) => (e.on = false)))).toMatch(/at least one entry must be on/);
    expect(refuse((s) => (s.arrival = [50, 100]))).toMatch(/slower than light speed/);
    expect(refuse((s) => (s.radius = 9000))).toMatch(/past the edge/);
    expect(refuse((s) => (s.recipe.find((e) => e.label === 'Lorenz-96 ring of 5')!.numbers = { N: 5, F: [8, 30] }))).toMatch(/ring of 5: drive F/);
    expect(refuse((s) => (s.recipe.find((e) => e.label === 'Lorenz-96 ring of 5')!.numbers = { N: 5, F: [2, 16.5] }))).toMatch(/drive F must stay within 0 to 16/);
    expect(refuse((s) => (s.spawnEvery = 1))).toMatch(/gap must be from 5/);
    expect(settingsProblem(gameSpawnSettings(), 100, 3500)).toBeNull();
  });

  it('draw at random stays within each setting’s limits, and the same draw repeats', () => {
    let s = gameSpawnSettings();
    for (let k = 0; k < 20; k++) for (const g of ['count', 'place', 'life', 'recipe'] as const) s = drawGroup(g, s, forkRng('lab-spawn-test', `${g}/${k}`), 100, 3500);
    expect(settingsProblem(s, 100, 3500)).toBeNull();
    expect(s.maxAlive).toBeLessThanOrEqual(SPAWN_LIMITS.maxAlive.draw[1]);
    expect(drawGroup('count', gameSpawnSettings(), forkRng('x', '1'), 100, 3500)).toEqual(drawGroup('count', gameSpawnSettings(), forkRng('x', '1'), 100, 3500));
  });

  it('saved and picked up again exactly, before and after a change of settings mid-run, never repeating an id', () => {
    const a = empty();
    start(a, settings((s) => Object.assign(s, { maxAlive: 6, spawnEvery: 30 })));
    run(a, 1200);
    expect(applyEdit(a, { kind: 'spawnSettings', settings: settings((s) => Object.assign(s, { maxAlive: 9, spawnEvery: 15, separation: 150 })) })).toBeNull();
    run(a, 1200);
    const saved = scenarioFromWorld(a);
    expect(saved.spawn?.maxAlive).toBe(9);
    expect(saved.spawnDrawn).toBe(a.spawnDrawn);
    const b = new World(scenarioSector(JSON.parse(JSON.stringify(saved)) as Scenario));
    b.labFindAll();
    run(a, 2000);
    run(b, 2000);
    expect(picture(b)).toEqual(picture(a));
    const ids = a.anomalies.map((x) => x.def.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('back to the game’s values: the settings go, and so do their clock factors', () => {
    const w = empty();
    start(w, settings((s) => (s.witness = 0.5)));
    expect(w.labSpawnSettings?.witness).toBe(0.5);
    expect(applyEdit(w, { kind: 'spawnSettings', settings: null })).toBeNull();
    expect(w.labSpawnSettings).toBeNull();
    expect(scenarioFromWorld(w).spawn).toBeUndefined();
  });
});
