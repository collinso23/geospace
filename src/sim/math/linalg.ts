import type { Rng } from '../rng';
import { sin, cos } from './strict';

export function identity(n: number): number[][] {
  return Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (i === j ? 1 : 0)));
}

export function matVec(m: number[][], v: number[]): number[] {
  return m.map((row) => {
    let s = 0;
    for (let j = 0; j < row.length; j++) s += row[j] * v[j];
    return s;
  });
}

export function matMul(a: number[][], b: number[][]): number[][] {
  const n = a.length, m = b[0].length, k = b.length;
  const out = Array.from({ length: n }, () => new Array<number>(m).fill(0));
  for (let i = 0; i < n; i++)
    for (let j = 0; j < m; j++) {
      let s = 0;
      for (let t = 0; t < k; t++) s += a[i][t] * b[t][j];
      out[i][j] = s;
    }
  return out;
}

export function meanOf(points: number[][]): number[] {
  const n = points[0].length;
  const m = new Array<number>(n).fill(0);
  for (const p of points) for (let i = 0; i < n; i++) m[i] += p[i];
  return m.map((x) => x / points.length);
}

export function covariance(points: number[][]): number[][] {
  const n = points[0].length;
  const mu = meanOf(points);
  const c = Array.from({ length: n }, () => new Array<number>(n).fill(0));
  for (const p of points) {
    for (let i = 0; i < n; i++) {
      const di = p[i] - mu[i];
      for (let j = i; j < n; j++) c[i][j] += di * (p[j] - mu[j]);
    }
  }
  const denom = Math.max(1, points.length - 1);
  for (let i = 0; i < n; i++)
    for (let j = i; j < n; j++) {
      c[i][j] /= denom;
      c[j][i] = c[i][j];
    }
  return c;
}

/**
 * Cyclic Jacobi eigen-decomposition of a real symmetric matrix.
 * Returns eigenvalues in descending order with matching eigenvectors as columns.
 */
export function symmetricEigen(input: number[][]): { values: number[]; vectors: number[][] } {
  const n = input.length;
  const a = input.map((r) => r.slice());
  const v = identity(n);
  for (let sweep = 0; sweep < 100; sweep++) {
    let off = 0;
    for (let p = 0; p < n; p++) for (let q = p + 1; q < n; q++) off += a[p][q] * a[p][q];
    if (off < 1e-24) break;
    for (let p = 0; p < n - 1; p++) {
      for (let q = p + 1; q < n; q++) {
        const apq = a[p][q];
        if (Math.abs(apq) < 1e-300) continue;
        const theta = (a[q][q] - a[p][p]) / (2 * apq);
        const t = (theta >= 0 ? 1 : -1) / (Math.abs(theta) + Math.sqrt(theta * theta + 1));
        const c = 1 / Math.sqrt(t * t + 1);
        const s = t * c;
        for (let k = 0; k < n; k++) {
          const akp = a[k][p], akq = a[k][q];
          a[k][p] = c * akp - s * akq;
          a[k][q] = s * akp + c * akq;
        }
        for (let k = 0; k < n; k++) {
          const apk = a[p][k], aqk = a[q][k];
          a[p][k] = c * apk - s * aqk;
          a[q][k] = s * apk + c * aqk;
        }
        for (let k = 0; k < n; k++) {
          const vkp = v[k][p], vkq = v[k][q];
          v[k][p] = c * vkp - s * vkq;
          v[k][q] = s * vkp + c * vkq;
        }
      }
    }
  }
  const order = Array.from({ length: n }, (_, i) => i).sort((i, j) => a[j][j] - a[i][i]);
  return {
    values: order.map((i) => a[i][i]),
    vectors: v.map((row) => order.map((i) => row[i])),
  };
}

/** A rows×cols matrix with orthonormal columns (Gram–Schmidt on gaussian draws). */
export function randomOrthonormalColumns(rows: number, cols: number, rng: Rng): number[][] {
  const columns: number[][] = [];
  while (columns.length < cols) {
    let c = Array.from({ length: rows }, () => rng.normal());
    for (const b of columns) {
      let d = 0;
      for (let i = 0; i < rows; i++) d += c[i] * b[i];
      c = c.map((x, i) => x - d * b[i]);
    }
    const l = Math.sqrt(c.reduce((s, x) => s + x * x, 0));
    if (l < 1e-6) continue;
    columns.push(c.map((x) => x / l));
  }
  return Array.from({ length: rows }, (_, i) => columns.map((c) => c[i]));
}

/** Apply a Givens rotation in the (i, j) plane to an n×n matrix, in place (left-multiply). */
export function rotatePlane(m: number[][], i: number, j: number, theta: number): void {
  const c = cos(theta), s = sin(theta);
  for (let k = 0; k < m[0].length; k++) {
    const a = m[i][k], b = m[j][k];
    m[i][k] = c * a - s * b;
    m[j][k] = s * a + c * b;
  }
}
