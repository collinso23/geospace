// The force lab's Undo and Save as pick a world up exactly where it was: every sighting's place in
// its own motion, its clock, the world's seed and tick.

import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import type { Scenario } from '../src/shared/lab';
import { scenarioFromWorld, scenarioSector } from '../src/sim/scenario';
import { World } from '../src/sim/world';

const file = (name: string) => JSON.parse(fs.readFileSync(path.resolve(__dirname, `../lab/scenarios/${name}.json`), 'utf8')) as Scenario;

/** A world picked up again from a scenario, as the lab loads one (no extra tick). */
function pickUp(s: Scenario): World {
  const w = new World(scenarioSector(s));
  w.labFindAll();
  return w;
}

/** Every sighting still in space (one that has coasted out or faded is gone, and isn't saved). */
const state = (w: World) =>
  w.anomalies.filter((a) => !a.faded).map((a) => ({ id: a.def.id, pos: a.pos, vel: a.vel, mass: a.mass, model: a.model.state(), life: a.life }));

describe('lab saves pick up exactly', () => {
  for (const name of ['scatter', 'two-body-orbit', 'falls-from-above']) {
    it(`${name}: a world rebuilt from itself matches the original, tick for tick`, () => {
      const a = new World(scenarioSector(file(name)));
      a.step();
      for (let t = 0; t < 300; t++) a.step();
      const b = pickUp(JSON.parse(JSON.stringify(scenarioFromWorld(a))) as Scenario);
      expect(b.tick).toBe(a.tick);
      expect(state(b)).toEqual(state(a));
      for (let t = 0; t < 300; t++) {
        a.step();
        b.step();
      }
      expect(state(b)).toEqual(state(a));
    });
  }

  it('a sighting keeps what is left of its clock, and what it began with', () => {
    const s = file('two-body-orbit');
    s.anomalies[1].life = 100;
    const a = new World(scenarioSector(s));
    for (let t = 0; t < 200; t++) a.step();
    const left = a.anomaly('an-s')!.life;
    expect(left).toBeLessThan(100);
    const saved = scenarioFromWorld(a);
    expect(saved.anomalies.find((x) => x.id === 'an-s')).toMatchObject({ life: left, lifeMax: 100 });
    const b = pickUp(saved);
    expect(b.anomaly('an-s')!.life).toBe(left);
    expect(b.anomaly('an-s')!.lifeMax).toBe(100);
  });

  it('saved under another name, every sighting keeps its orientation and sensor mapping', () => {
    const a = new World(scenarioSector(file('scatter')));
    a.step();
    const b = pickUp({ ...scenarioFromWorld(a), name: 'renamed' });
    for (const an of a.anomalies) {
      expect(b.anomaly(an.def.id)!.frame).toEqual(an.frame);
      expect(b.anomaly(an.def.id)!.embedding).toEqual(an.embedding);
    }
  });
});
