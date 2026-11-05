// The force lab's Spawning switch: the game's own spawner in a lab world, counting only its own.

import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { SECTOR_01 } from '../src/content/sector01';
import type { Scenario } from '../src/shared/lab';
import { dist3, len3 } from '../src/sim/math/vec';
import { scenarioFromWorld, scenarioSector } from '../src/sim/scenario';
import { World } from '../src/sim/world';

const file = (name: string) => JSON.parse(fs.readFileSync(path.resolve(__dirname, `../lab/scenarios/${name}.json`), 'utf8')) as Scenario;
const LIFE = SECTOR_01.life!;
const spawnedAlive = (w: World) => w.anomalies.filter((a) => a.spawned && !a.faded);
const run = (w: World, ticks: number) => {
  for (let i = 0; i < ticks; i++) w.step();
};
function lab(name: string): World {
  const w = new World(scenarioSector(file(name)));
  w.step();
  return w;
}

describe('lab spawning', () => {
  it('switched on in the sandbox: three at once with staggered clocks, then more, never past five of its own', () => {
    const w = lab('sandbox');
    const placed = w.anomalies.length;
    w.labSetSpawning(LIFE);
    const first = spawnedAlive(w);
    expect(first).toHaveLength(3);
    const shares = first.map((a) => a.life / a.lifeMax).sort((p, q) => q - p);
    expect(shares[0]).toBeGreaterThan(shares[2]);
    let most = 0;
    for (let i = 0; i < 4000; i++) {
      w.step();
      most = Math.max(most, spawnedAlive(w).length);
    }
    expect(most).toBeGreaterThan(3);
    expect(most).toBeLessThanOrEqual(LIFE.maxAlive);
    // The hand-placed ones last: any of them gone has coasted out of the sector (the heavy flows
    // fling things), never faded on a clock.
    expect(w.anomalies.filter((a) => !a.spawned)).toHaveLength(placed);
    const handPlaced = new Set(w.anomalies.filter((a) => !a.spawned).map((a) => a.def.id));
    expect(w.fadedSightings.filter((f) => handPlaced.has(f.anomalyId)).every((f) => f.why === 'left')).toBe(true);
  });

  it('off and straight back on brings none while three are alive; with one left, two', () => {
    const w = lab('empty');
    w.labSetSpawning(LIFE);
    w.labSetSpawning(null);
    w.labSetSpawning(LIFE);
    expect(spawnedAlive(w)).toHaveLength(3);
    w.labRemove(spawnedAlive(w).slice(0, 2).map((a) => a.def.id));
    w.labSetSpawning(null);
    w.labSetSpawning(LIFE);
    expect(spawnedAlive(w)).toHaveLength(3);
    // No sighting ever comes twice.
    const ids = w.anomalies.map((a) => a.def.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('with no ships, they arrive anywhere in the sector ball, all at least 420 apart', () => {
    const w = lab('empty');
    w.labSetSpawning(LIFE);
    const first = spawnedAlive(w);
    for (let i = 0; i < first.length; i++) for (let j = i + 1; j < first.length; j++) expect(dist3(first[i].pos, first[j].pos)).toBeGreaterThanOrEqual(LIFE.separation);
    run(w, 3000);
    // Every one appeared inside the ball, wherever it is now.
    for (const a of w.anomalies) expect(len3(a.def.pos)).toBeLessThanOrEqual(1400);
    expect(new Set(w.anomalies.map((a) => Math.sign(a.def.pos[1]))).size).toBeGreaterThan(1);
  });

  it('switched off, nothing new comes and the spawned ones fade on their own clocks', () => {
    const w = lab('empty');
    w.labSetSpawning(LIFE);
    w.labSetSpawning(null);
    const n = w.anomalies.length;
    run(w, Math.ceil(LIFE.lifetime * 1.2 * 10) + 10);
    expect(w.anomalies).toHaveLength(n);
    expect(w.anomalies.every((a) => a.faded)).toBe(true);
  });

  it('the same scenario brings the same sightings, in the same places', () => {
    const [a, b] = [lab('empty'), lab('empty')];
    for (const w of [a, b]) {
      w.labSetSpawning(LIFE);
      run(w, 2000);
    }
    expect(b.anomalies.map((x) => [x.def.id, x.def.generator, x.def.pos])).toEqual(a.anomalies.map((x) => [x.def.id, x.def.generator, x.def.pos]));
  });

  it('saved and picked up again: no fresh three, no repeated ids, and the spawner carries on', () => {
    const a = lab('empty');
    a.labSetSpawning(LIFE);
    run(a, 2500);
    const saved = scenarioFromWorld(a);
    expect(saved.spawning).toBe(true);
    expect(saved.spawnedSoFar).toBe(a.spawnedSoFar);
    const b = new World(scenarioSector(saved));
    b.labFindAll();
    expect(spawnedAlive(b).map((x) => x.def.id)).toEqual(spawnedAlive(a).map((x) => x.def.id));
    run(b, 3000);
    const ids = b.anomalies.map((x) => x.def.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(b.spawnedSoFar).toBeGreaterThan(a.spawnedSoFar);
  });
});
