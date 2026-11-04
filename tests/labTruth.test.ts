// The force lab's hidden truth: perfect readings confirm every kind under its real label, and asking
// for them leaves the world exactly as it would have been.

import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildPlateSvg } from '../src/client/plates/plate';
import { CATALOG_P2 } from '../src/content/catalog';
import type { Scenario } from '../src/shared/lab';
import { revealFor } from '../src/sim/anomalies/create';
import type { AnomalyDef } from '../src/sim/anomalies/spec';
import { labTruth } from '../src/sim/labTruth';
import { scenarioSector } from '../src/sim/scenario';
import { World } from '../src/sim/world';

const alone = (e: (typeof CATALOG_P2)[number], i: number): Scenario => ({
  name: `truth-${i}`, laws: { G: 1, massScale: 0.15, c: null },
  anomalies: [{ id: 'an-x', generator: e.generator, params: { ...e.params }, radius: e.radius, pos: [0, 0, 0] }],
  units: [],
});

describe('lab truth', () => {
  for (const [i, e] of CATALOG_P2.entries()) {
    it(`perfect readings confirm ${e.generator} ${JSON.stringify(e.params)} under its real label`, () => {
      const w = new World(scenarioSector(alone(e, i)));
      w.step();
      const t = labTruth(w, 'an-x')!;
      expect(t.shortfall, t.shortfall.join(' · ')).toEqual([]);
      expect(t.discovery?.tier).toBe('confirmed');
      const def: AnomalyDef = { id: 'an-x', generator: e.generator as AnomalyDef['generator'], params: e.params, pos: [0, 0, 0], radius: e.radius };
      expect(t.discovery?.reveal?.label).toBe(revealFor(def).label);
      expect(t.label).toBe(revealFor(def).label);
      expect(t.observations).toHaveLength(3);
    });
  }

  it('asking for the truth leaves the world as it would have been, tick for tick', () => {
    const s = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../lab/scenarios/sandbox.json'), 'utf8')) as Scenario;
    const a = new World(scenarioSector(s));
    const b = new World(scenarioSector(s));
    a.step();
    b.step();
    for (const an of a.anomalies) labTruth(a, an.def.id);
    const state = (w: World) => JSON.stringify({ an: w.anomalies.map((x) => [x.pos, x.vel, x.mass, x.model.state()]), u: w.units.map((x) => [x.pos, x.vel]), obs: w.observations.length });
    for (let t = 0; t < 600; t++) {
      a.step();
      b.step();
      if (t % 50 === 0) expect(state(a)).toBe(state(b));
    }
    expect(state(a)).toBe(state(b));
  });

  it('a plate given a stamp shows it', () => {
    const svg = buildPlateSvg({ designation: 'Anomaly α', sectorName: 'Lab', rulesVersion: 23, observations: [], stamp: 'LAB · HIDDEN TRUTH — NOT A DISCOVERY' });
    expect(svg).toContain('LAB · HIDDEN TRUTH — NOT A DISCOVERY');
  });
});
