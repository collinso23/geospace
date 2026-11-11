// The force lab's rule families: a rule and a few numbers, and whatever shape the rule makes.

import { describe, expect, it } from 'vitest';
import type { Scenario } from '../src/shared/lab';
import { createModel } from '../src/sim/anomalies/create';
import { mirrorNormals, wythoff } from '../src/sim/anomalies/mirrors';
import { RegularPolytope } from '../src/sim/anomalies/polytope24';
import type { AnomalyDef } from '../src/sim/anomalies/spec';
import { labTruth } from '../src/sim/labTruth';
import { ruleDefaults, ruleLabel, ruleProblem } from '../src/sim/ruleFamilies';
import { scenarioSector } from '../src/sim/scenario';
import { World } from '../src/sim/world';

/** A body of one family alone in a lab world, run one tick, so `labTruth` can read it. */
export function alone(generator: string, params: Record<string, number>, radius = 24): World {
  const s: Scenario = { name: 'rule-alone', laws: { G: 1, massScale: 0.15, c: null }, anomalies: [{ id: 'an-r', generator, params, radius, pos: [0, 0, 0] }], units: [] };
  const w = new World(scenarioSector(s));
  w.step();
  return w;
}

const def = (generator: string, params: Record<string, number>): AnomalyDef => ({ id: 'an-r', generator: generator as AnomalyDef['generator'], params, pos: [0, 0, 0], radius: 24 });

describe('rule families: mirrors (Wythoff’s construction)', () => {
  const counts = (angles: number[], off: number[]) => {
    const r = wythoff(angles, [...angles, 0].map((_, i) => off.includes(i + 1)));
    if ('problem' in r) throw new Error(r.problem);
    return [r.corners.length, r.edges.length];
  };

  it.each([
    [[4, 3, 3], [1], 16, 32, 'tesseract'],
    [[4, 3, 3], [4], 8, 24, '16-cell'],
    [[3, 4, 3], [1], 24, 96, '24-cell'],
    [[3, 3, 3], [1], 5, 10, '5-cell'],
    [[3, 3, 5], [1], 120, 720, '600-cell'],
    [[4, 3], [1], 8, 12, 'cube'],
    [[3, 5], [1], 12, 30, 'icosahedron'],
  ] as const)('%j off %j: %i corners and %i edges (a %s)', (angles, off, V, E, _name) => {
    expect(counts([...angles], [...off])).toEqual([V, E]);
  });

  it('off the middle mirror of 3·3·3: the rectified 5-cell, 10 corners and 30 edges', () => {
    expect(counts([3, 3, 3], [2])).toEqual([10, 30]);
  });

  it('3·2·4 off mirrors 1 and 4: a triangle-by-square duoprism, 12 corners and 24 edges', () => {
    expect(counts([3, 2, 4], [1, 4])).toEqual([12, 24]);
  });

  it('mirrors whose images tile space forever make no finite shape, and are refused', () => {
    expect(mirrorNormals([3, 3, 6])).toBeNull();
    expect(mirrorNormals([4, 4])).toBeNull(); // the square tiling, flat and endless
    expect(ruleProblem('mirrorShape', { ...ruleDefaults('mirrorShape'), m1: 3, m2: 3, m3: 6 })).toMatch(/no finite shape/);
  });

  it('a shape with more corners than can be drawn is refused; the 120-cell’s 600 is the most allowed', () => {
    const d = ruleDefaults('mirrorShape');
    expect(ruleProblem('mirrorShape', { ...d, m1: 5, m2: 3, m3: 3, off: 1 })).toBeNull();
    expect(ruleProblem('mirrorShape', { ...d, mirrors: 5, m1: 4, m2: 3, m3: 3, m4: 3, off: 31 })).toMatch(/too many/);
  });

  it('numbers out of reach, or not whole, are refused', () => {
    const d = ruleDefaults('mirrorShape');
    expect(ruleProblem('mirrorShape', { ...d, m1: 7 })).toMatch(/reaches 2 to 6/);
    expect(ruleProblem('mirrorShape', { ...d, mirrors: 3.5 })).toMatch(/whole/);
    expect(ruleProblem('mirrorShape', { ...d, mirrors: 3, off: 8 })).toMatch(/sits off/);
    expect(ruleProblem('mirrorShape', { ...d, off: 0 })).toMatch(/reaches/);
  });

  it('names a shape only when it has a name', () => {
    const d = ruleDefaults('mirrorShape');
    expect(ruleLabel('mirrorShape', d)).toBe('mirrors 4·3·3, off 1: a tesseract');
    expect(ruleLabel('mirrorShape', { ...d, m1: 3, off: 2 })).toBe('mirrors 3·3·3, off 2: 10 corners, 30 edges');
  });

  it('a mirror tesseract is today’s tesseract: the same distances between corners, the same weight', () => {
    const m = createModel(def('mirrorShape', ruleDefaults('mirrorShape')));
    const t = new RegularPolytope('tesseract', 0.27, 0.19);
    const shapeOf = (model: { structure(): { kind: string; vertices?: number[][] }; scale: number }) => {
      const v = (model.structure() as { vertices: number[][] }).vertices.map((p) => p.map((x) => x / model.scale));
      const d: number[] = [];
      for (let a = 0; a < v.length; a++) for (let b = a + 1; b < v.length; b++) d.push(Math.round(Math.hypot(...v[a].map((x, k) => x - v[b][k])) * 1e6));
      return d.sort((x, y) => x - y);
    };
    expect(shapeOf(m)).toEqual(shapeOf(t));
    expect(m.energy()).toBeCloseTo(t.energy(), 12);
  });

  it('read with perfect instruments, a mirror tesseract is confirmed as a tesseract', () => {
    const w = alone('mirrorShape', ruleDefaults('mirrorShape'));
    const truth = labTruth(w, 'an-r')!;
    expect(truth.evidence.structure?.reading).toMatchObject({ kind: 'discrete', vertexCount: 16, edgeCount: 32 });
    expect(truth.evidence.dimension?.value).toBe(4);
    expect(truth.discovery?.tier).toBe('confirmed');
    expect(truth.discovery?.title).toMatch(/tesseract/);
  });

  it('a 3D shape turns in one plane and spans three directions', () => {
    const w = alone('mirrorShape', { ...ruleDefaults('mirrorShape'), mirrors: 3, m1: 3, m2: 5 });
    const truth = labTruth(w, 'an-r')!;
    expect(truth.evidence.structure?.reading).toMatchObject({ kind: 'discrete', vertexCount: 12, edgeCount: 30 });
    expect(truth.evidence.dimension?.value).toBe(3);
  });
});
