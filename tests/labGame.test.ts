// The lab's `game` scenario: the game's own start with the lab's tools, finding sightings as the game
// does (scenario `finding: 'game'`). The same arrivals as a new game; nothing found but by ships; a
// Nullspace sighting never.

import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { SECTOR_01 } from '../src/content/sector01';
import type { Scenario } from '../src/shared/lab';
import { scenarioFromWorld, scenarioSector } from '../src/sim/scenario';
import { buildSnapshot } from '../src/sim/visibility';
import { World } from '../src/sim/world';

const file = (name: string) => JSON.parse(fs.readFileSync(path.resolve(__dirname, `../lab/scenarios/${name}.json`), 'utf8')) as Scenario;

describe('the lab’s game scenario', () => {
  it('twenty minutes of it: the same arrivals as a new game, found only by ships, a hidden one never', () => {
    const lab = new World(scenarioSector(file('game')));
    const game = new World(SECTOR_01);
    expect(lab.anomalies.filter((a) => a.detected)).toHaveLength(0);
    let shown = '';
    for (let i = 0; i < 20 * 600; i++) {
      lab.step();
      game.step();
      if (i % 300 === 0) shown += JSON.stringify(buildSnapshot(lab, 1).anomalies.map((a) => a.id));
    }
    const arrivals = (w: World) => w.anomalies.map((a) => ({ id: a.def.id, generator: a.def.generator, pos: a.def.pos, born: a.born, layer: a.def.layer }));
    expect(arrivals(lab)).toEqual(arrivals(game));
    expect(lab.anomalies.some((a) => a.def.layer === 'null')).toBe(true);
    // Found as the game finds them: the same sightings, by the same ships, at the same ticks.
    const found = (w: World) => w.anomalies.filter((a) => a.detected).map((a) => `${a.def.id}:${a.designation}`);
    expect(found(lab)).toEqual(found(game));
    expect(lab.anomalies.filter((a) => a.def.layer === 'null').every((a) => !a.detected)).toBe(true);
    expect(shown).not.toMatch(/null-/);
    expect(lab.events.some((e) => e.type === 'signal_detected')).toBe(true);
  }, 30_000); // about 4 s alone (two worlds, twenty minutes each)

  it('Save as keeps the way of finding; every other scenario still finds everything at once', () => {
    const w = new World(scenarioSector(file('game')));
    w.step();
    const saved = scenarioFromWorld(w);
    expect(saved.finding).toBe('game');
    expect(scenarioSector(saved).revealAll).toBe(false);
    const sandbox = new World(scenarioSector(file('sandbox')));
    sandbox.step();
    expect(scenarioFromWorld(sandbox).finding).toBeUndefined();
    expect(sandbox.anomalies.every((a) => a.detected)).toBe(true);
  });
});
