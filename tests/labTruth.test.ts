// The force lab's hidden truth: perfect readings confirm every kind under its real label, and asking
// for them leaves the world exactly as it would have been.

import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildPlateSvg } from '../src/client/plates/plate';
import { NEWER, SECTOR_01_RECIPE } from '../src/content/recipes';
import { settingOf, type RecipeEntry } from '../src/sim/recipe';
import type { LabOp, Scenario } from '../src/shared/lab';
import type { ServerMessage } from '../src/shared/protocol';
import { revealFor } from '../src/sim/anomalies/create';
import type { AnomalyDef } from '../src/sim/anomalies/spec';
import { labTruth } from '../src/sim/labTruth';
import { runLabOp } from '../src/sim/labView';
import { buildSnapshot } from '../src/sim/visibility';
import { scenarioSector } from '../src/sim/scenario';
import { World } from '../src/sim/world';

const alone = (e: RecipeEntry, i: number): Scenario => ({
  name: `truth-${i}`, laws: { G: 1, massScale: 0.15, c: null },
  anomalies: [{ id: 'an-x', ...settingOf(e), pos: [0, 0, 0] }],
  units: [],
});

describe('lab truth', () => {
  for (const [i, e] of SECTOR_01_RECIPE.entries()) {
    it(`perfect readings confirm the ${e.label} under its rule's label`, () => {
      const w = new World(scenarioSector(alone(e, i)));
      w.step();
      const t = labTruth(w, 'an-x')!;
      expect(t.shortfall, t.shortfall.join(' · ')).toEqual([]);
      expect(t.discovery?.tier).toBe('confirmed');
      const def: AnomalyDef = { id: 'an-x', ...settingOf(e), pos: [0, 0, 0] };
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

describe('lab truth holograms', () => {
  const sandbox = () => {
    const s = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../lab/scenarios/sandbox.json'), 'utf8')) as Scenario;
    const w = new World(scenarioSector(s));
    w.step();
    const sent: ServerMessage[] = [];
    const host = { world: () => w, setWorld: () => {}, send: (m: ServerMessage) => void sent.push(m), restart: () => {}, snapshot: () => {} };
    return { w, op: (op: LabOp) => runLabOp(op, host) };
  };
  const view = (w: World, id: string) => buildSnapshot(w, 1).anomalies.find((a) => a.id === id)!;

  it('with truth shadows on, a sighting whose truth is known shows its clearest view, marked as lab truth', () => {
    const { w, op } = sandbox();
    const [a, b] = w.anomalies.map((x) => x.def.id);
    op({ type: 'truthShadows', on: true });
    op({ type: 'truth', anomalyId: a });
    expect(view(w, a).labTruth).toBe(true);
    expect(view(w, a).projection).toBeDefined();
    // Not asked yet: no hologram.
    expect(view(w, b).projection).toBeUndefined();
    // An earned shadow always wins.
    const an = w.anomaly(a)!;
    an.basis = [[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 0]].map((r) => [...r, ...new Array(Math.max(0, an.model.n - 4)).fill(0)]);
    an.projectionObservationId = 'obs-earned';
    expect(view(w, a).labTruth).toBeUndefined();
    expect(view(w, a).projection?.observationId).toBe('obs-earned');
  });

  it('turning it off takes the holograms away, and the world runs exactly as without them', () => {
    const one = sandbox(), two = sandbox();
    one.op({ type: 'truthShadows', on: true });
    for (const an of one.w.anomalies) one.op({ type: 'truth', anomalyId: an.def.id });
    for (let t = 0; t < 300; t++) {
      one.w.step();
      two.w.step();
      buildSnapshot(one.w, 1);
    }
    expect(one.w.logHash()).toBe(two.w.logHash());
    expect(one.w.anomalies.map((x) => x.pos)).toEqual(two.w.anomalies.map((x) => x.pos));
    one.op({ type: 'truthShadows', on: false });
    expect(buildSnapshot(one.w, 1).anomalies.some((a) => a.labTruth || a.projection)).toBe(false);
  });
});

describe('lab truth of the new object', () => {
  it('the rectified tesseract has no name: perfect readings confirm it by description', () => {
    const w = new World(scenarioSector(alone(NEWER.rectifiedTesseract, 99)));
    w.step();
    const t = labTruth(w, 'an-x')!;
    expect(t.discovery).toMatchObject({ tier: 'confirmed', ruleId: 'described-shape', name: 'a rigid 4D shape: 32 corners, 96 edges, one edge length, every corner alike' });
    expect(t.label).toBe('mirrors 4·3·3, off 2: 32 corners, 96 edges');
  });
});
