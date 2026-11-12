// Names for shapes, only where a shape truly has one: the regular shapes in every dimension, checked
// by counts, one edge length, every corner alike, and the distances between corners.

import { describe, expect, it } from 'vitest';
import { wythoff } from '../src/sim/anomalies/mirrors';
import { polytopeEdges } from '../src/sim/anomalies/polytope24';
import { ruleLabel } from '../src/sim/ruleFamilies';
import { distanceSpectrum, nameShape, regularShapes, shapeFacts, spanOf } from '../src/sim/shapeNames';

const choose = (n: number, r: number): number => {
  let out = 1;
  for (let i = 1; i <= r; i++) out = (out * (n - r + i)) / i;
  return Math.round(out);
};

/** A rigid turn in the plane of axes 0 and 1, and a change of size: nothing a name may depend on. */
const turned = (points: number[][], angle = 0.7, size = 3.7) =>
  points.map((p) => p.map((x, i) => (i === 0 ? Math.cos(angle) * p[0] - Math.sin(angle) * p[1] : i === 1 ? Math.sin(angle) * p[0] + Math.cos(angle) * p[1] : x) * size));

/** The shape Wythoff's construction makes, as corners and edges. */
const mirrors = (angles: number[], off: boolean[]) => {
  const r = wythoff(angles, off);
  if ('problem' in r) throw new Error(r.problem);
  return r;
};

describe('the regular shapes in every dimension', () => {
  it('lists ten polygons, five solids, six 4D shapes, and three in each dimension above', () => {
    expect(regularShapes(2).map((s) => s.name)).toEqual(['triangle', 'square', 'pentagon', 'hexagon', 'heptagon', 'octagon', 'nonagon', 'decagon', 'hendecagon', 'dodecagon']);
    expect(regularShapes(3).map((s) => `${s.name} ${s.V}/${s.E}`)).toEqual(['tetrahedron 4/6', 'cube 8/12', 'octahedron 6/12', 'dodecahedron 20/30', 'icosahedron 12/30']);
    expect(regularShapes(4).map((s) => `${s.name} ${s.V}/${s.E}`)).toEqual(['5-cell 5/10', 'tesseract 16/32', '16-cell 8/24', '24-cell 24/96', '600-cell 120/720', '120-cell 600/1200']);
    for (const k of [5, 6, 7, 8]) {
      const [simplex, cube, cross] = regularShapes(k);
      expect([simplex.V, simplex.E]).toEqual([k + 1, (k * (k + 1)) / 2]);
      expect([cube.V, cube.E]).toEqual([2 ** k, k * 2 ** (k - 1)]);
      expect([cross.V, cross.E]).toEqual([2 * k, 2 * k * (k - 1)]);
      expect(cube.faces).toBe(2 ** (k - 2) * choose(k, 2));
    }
    expect(regularShapes(6)[1]).toMatchObject({ name: '6-cube', alias: 'hexeract', schlafli: '{4,3,3,3,3}' });
    expect(regularShapes(1)).toEqual([]);
  });

  it.each([2, 3, 4, 5, 6, 7, 8])('every regular shape in %iD names itself, turned and resized, and its edges join nearest corners', (k) => {
    for (const s of regularShapes(k)) {
      if (s.V > 200) continue; // the 120-cell: checked below, once
      expect(polytopeEdges(s.vertices())).toHaveLength(s.E);
      expect(nameShape(shapeFacts(turned(s.vertices()), s.edges()))?.name).toBe(s.name);
    }
  });

  it('names the 120-cell (600 corners) from its own corners', () => {
    const s = regularShapes(4).find((x) => x.name === '120-cell')!;
    expect(nameShape(shapeFacts(s.vertices(), s.edges()))?.name).toBe('120-cell');
  });

  it('measures the tesseract’s corner distances as 1, √2, √3 and 2 edges', () => {
    const t = regularShapes(4)[1];
    expect(distanceSpectrum(t.vertices(), t.edges())).toEqual([1, 1.414, 1.732, 2]);
  });

  it('names nothing that only shares counts: shapes that are not regular get no name', () => {
    const rectified5cell = mirrors([3, 3, 3], [false, true, false, false]);
    const cuboctahedron = mirrors([4, 3], [false, true, false]);
    const runcinated = mirrors([4, 3, 3], [true, false, false, true]);
    const truncated = mirrors([4, 3, 3], [true, true, false, false]);
    expect([rectified5cell, cuboctahedron, runcinated, truncated].map((r) => `${r.corners.length}/${r.edges.length}`)).toEqual(['10/30', '12/24', '64/192', '64/128']);
    for (const r of [rectified5cell, cuboctahedron, runcinated, truncated]) expect(nameShape(shapeFacts(r.corners, r.edges))).toBeNull();
  });

  it('a stretched tesseract keeps its counts but has two edge lengths, so it is not one', () => {
    const t = regularShapes(4)[1];
    const box = t.vertices().map((p) => p.map((x, i) => (i === 0 ? x * 1.3 : x)));
    const f = shapeFacts(box, t.edges());
    expect([f.V, f.E, f.lengths.length]).toEqual([16, 32, 2]);
    expect(nameShape(f)).toBeNull();
  });

  it('counts the directions a shape spans: a tetrahedron made by four mirrors is still 3D, and named', () => {
    const r = mirrors([3, 3, 2], [true, false, false, false]);
    expect(spanOf(r.corners)).toBe(3);
    expect(ruleLabel('mirrorShape', { mirrors: 4, m1: 3, m2: 3, m3: 2, off: 1, omega1: 0.3, omega2: 0.2 })).toBe('mirrors 3·3·2, off 1: a tetrahedron');
  });
});
