import { describe, expect, it } from 'vitest';
import { covariance, matVec, randomOrthonormalColumns, symmetricEigen } from '../src/sim/math/linalg';
import { Rng, forkRng } from '../src/sim/rng';

describe('rng', () => {
  it('is deterministic per seed and label', () => {
    const a = forkRng('seed', 'x'), b = forkRng('seed', 'x'), c = forkRng('seed', 'y');
    const sa = Array.from({ length: 5 }, () => a.next());
    expect(Array.from({ length: 5 }, () => b.next())).toEqual(sa);
    expect(Array.from({ length: 5 }, () => c.next())).not.toEqual(sa);
  });

  it('normal draws have roughly zero mean and unit variance', () => {
    const r = new Rng(7);
    const xs = Array.from({ length: 20000 }, () => r.normal());
    const mean = xs.reduce((s, x) => s + x, 0) / xs.length;
    const variance = xs.reduce((s, x) => s + (x - mean) ** 2, 0) / xs.length;
    expect(Math.abs(mean)).toBeLessThan(0.03);
    expect(Math.abs(variance - 1)).toBeLessThan(0.05);
  });
});

describe('linear algebra', () => {
  it('Jacobi recovers known eigenvalues and eigenvectors', () => {
    const m = [
      [4, 1, 0],
      [1, 3, 1],
      [0, 1, 2],
    ];
    const { values, vectors } = symmetricEigen(m);
    // Characteristic roots of this matrix: 3 ± √3 and 3.
    expect(values[0]).toBeCloseTo(3 + Math.sqrt(3), 9);
    expect(values[1]).toBeCloseTo(3, 9);
    expect(values[2]).toBeCloseTo(3 - Math.sqrt(3), 9);
    for (let k = 0; k < 3; k++) {
      const v = vectors.map((row) => row[k]);
      const mv = matVec(m, v);
      mv.forEach((x, i) => expect(x).toBeCloseTo(values[k] * v[i], 9));
    }
  });

  it('random embeddings have orthonormal columns', () => {
    const e = randomOrthonormalColumns(8, 5, new Rng(3));
    for (let a = 0; a < 5; a++)
      for (let b = 0; b < 5; b++) {
        const dot = e.reduce((s, row) => s + row[a] * row[b], 0);
        expect(dot).toBeCloseTo(a === b ? 1 : 0, 10);
      }
  });

  it('covariance of an axis-aligned cloud is diagonal', () => {
    const pts = [[1, 0], [-1, 0], [0, 2], [0, -2]];
    const c = covariance(pts);
    expect(c[0][1]).toBeCloseTo(0, 12);
    expect(c[1][1]).toBeGreaterThan(c[0][0]);
  });
});
