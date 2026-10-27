// Known-math oracles: every instrument reading must follow from the object's real mathematics.

import { describe, expect, it } from 'vitest';
import { Lorenz96 } from '../src/sim/anomalies/lorenz96';
import { Polytope24, polytope24Edges, polytope24Vertices } from '../src/sim/anomalies/polytope24';
import { lyapunovBenettin, rigidity } from '../src/sim/instruments/dynamicsProbe';
import { measureStructure, periodicityResidual, projectionBasis } from '../src/sim/instruments/projection';
import { SENSOR_DIM, runSpatialAnalyzer } from '../src/sim/instruments/spatialAnalyzer';
import { randomOrthonormalColumns } from '../src/sim/math/linalg';
import { Rng } from '../src/sim/rng';

const polytope = () => new Polytope24(0.31, 0.17);
const lorenz = () => new Lorenz96(5, 8, 0.5);

describe('24-cell', () => {
  it('has 24 vertices and 96 equal edges', () => {
    const v = polytope24Vertices();
    const e = polytope24Edges(v);
    expect(v).toHaveLength(24);
    expect(e).toHaveLength(96);
    // every vertex has 8 neighbours
    const degree = new Array(24).fill(0);
    for (const [a, b] of e) {
      degree[a]++;
      degree[b]++;
    }
    expect(new Set(degree)).toEqual(new Set([8]));
  });

  it('structure reading is discrete and regular', () => {
    const r = measureStructure(polytope(), 1, new Rng(1));
    expect(r).toMatchObject({ kind: 'discrete', vertexCount: 24, edgeCount: 96, regular: true });
  });

  it('is rigid and non-divergent', () => {
    const m = polytope();
    const before = m.parts();
    for (let i = 0; i < 200; i++) m.advance(0.1);
    expect(rigidity(before, m.parts())).toBeLessThan(1e-9);
    expect(Math.abs(lyapunovBenettin(m))).toBeLessThan(1e-6);
  });

  it('occupies exactly 4 of 8 sensor directions', () => {
    const m = polytope();
    const e = randomOrthonormalColumns(SENSOR_DIM, 4, new Rng(11));
    expect(runSpatialAnalyzer(m, e, 0.7, new Rng(2)).dimension).toBe(4);
  });
});

describe('Lorenz-96 (N=5, F=8)', () => {
  it('is chaotic: positive largest Lyapunov exponent', () => {
    expect(lyapunovBenettin(lorenz())).toBeGreaterThan(0.2);
  });

  it('occupies exactly 5 of 8 sensor directions', () => {
    const e = randomOrthonormalColumns(SENSOR_DIM, 5, new Rng(12));
    expect(runSpatialAnalyzer(lorenz(), e, 0.7, new Rng(3)).dimension).toBe(5);
  });

  it('never repeats, while a periodic orbit does', () => {
    const m = lorenz();
    const s = m.structure();
    if (s.kind !== 'continuous') throw new Error('expected a continuous structure');
    expect(periodicityResidual(s.trail, 2 * m.scale)).toBeGreaterThan(0.05);
    const circle = Array.from({ length: 600 }, (_, i) => [Math.cos(i * 0.1), Math.sin(i * 0.1), 0, 0, 0]);
    expect(periodicityResidual(circle, 2)).toBeLessThan(0.01);
  });

  it('is not rigid', () => {
    const m = lorenz();
    const before = m.parts();
    for (let i = 0; i < 200; i++) m.advance(0.1);
    expect(rigidity(before, m.parts())).toBeGreaterThan(0.05);
  });
});

describe('projection', () => {
  it('basis rows are orthonormal and depend on the baseline', () => {
    const a = projectionBasis(5, [1, 0, 0]);
    const b = projectionBasis(5, [0, 0, 1]);
    for (let i = 0; i < 3; i++)
      for (let j = 0; j < 3; j++) {
        const dot = a[i].reduce((s, x, k) => s + x * a[j][k], 0);
        expect(dot).toBeCloseTo(i === j ? 1 : 0, 10);
      }
    expect(a).not.toEqual(b);
  });
});
