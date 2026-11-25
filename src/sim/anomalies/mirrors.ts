import { normN } from '../math/vec';
import { cos, sq } from '../math/strict';

// The Mirrors rule family (force lab, dev only): reflect one point in a chain of mirrors through the
// centre; every reflection of a reflection is a corner (Wythoff's construction, Coxeter's *Regular
// Polytopes*). The mirrors' angles and which mirrors the point sits off decide the shape: the regular
// and uniform shapes in any dimension, from a few whole numbers.

/** At most this many corners: more is too many to draw (the 120-cell has 600). */
export const MIRROR_CORNER_CAP = 600;

/**
 * A chain of mirrors, each meeting the next at π/mᵢ and the others at right angles, as unit normals
 * with rᵢ·rⱼ = −cos(π/mᵢⱼ): the rows of the Cholesky factor of that angle matrix. Their reflections
 * make a finite group exactly when the matrix is positive definite (Coxeter); otherwise the mirrors
 * tile space forever and there is no finite shape (null).
 */
export function mirrorNormals(angles: readonly number[]): number[][] | null {
  const n = angles.length + 1;
  const g = (i: number, j: number) => (i === j ? 1 : Math.abs(i - j) === 1 ? -cos(Math.PI / angles[Math.min(i, j)]) : 0);
  const L = Array.from({ length: n }, () => new Array<number>(n).fill(0));
  for (let i = 0; i < n; i++)
    for (let j = 0; j <= i; j++) {
      let s = g(i, j);
      for (let k = 0; k < j; k++) s -= L[i][k] * L[j][k];
      if (i === j) {
        if (s <= 1e-9) return null;
        L[i][i] = Math.sqrt(s);
      } else L[i][j] = s / L[j][j];
    }
  return L;
}

export type MirrorShapeResult =
  | { corners: number[][]; edges: [number, number][] }
  | { problem: 'infinite' | 'too many' | 'no seed' };

/**
 * The corners and edges the mirrors make, on the unit sphere. The starting point sits on every mirror
 * it isn't off (rᵢ·s = 0) and the same height above each one it is off (rᵢ·s = 1). Reflecting it in
 * every mirror, and every image again, until nothing new appears, gives the corners. Each edge joins a
 * corner to its image in a mirror the start sits off, so every edge has one length, 2 / |s|.
 */
export function wythoff(angles: readonly number[], off: readonly boolean[], cap = MIRROR_CORNER_CAP): MirrorShapeResult {
  const L = mirrorNormals(angles);
  if (!L) return { problem: 'infinite' };
  if (!off.some(Boolean)) return { problem: 'no seed' };
  const n = L.length;
  const s = new Array<number>(n).fill(0);
  for (let i = 0; i < n; i++) {
    let v = off[i] ? 1 : 0;
    for (let k = 0; k < i; k++) v -= L[i][k] * s[k];
    s[i] = v / L[i][i];
  }
  const len = normN(s);
  const edge2 = sq(2 / len);
  const seed = s.map((x) => x / len);
  const key = (p: number[]) => p.map((x) => Math.round(x * 1e7)).join(',');
  const corners = [seed];
  const seen = new Set([key(seed)]);
  for (let at = 0; at < corners.length; at++) {
    const p = corners[at];
    for (const r of L) {
      const d = 2 * p.reduce((acc, x, k) => acc + x * r[k], 0);
      const q = p.map((x, k) => x - d * r[k]);
      const kq = key(q);
      if (seen.has(kq)) continue;
      if (corners.length >= cap) return { problem: 'too many' };
      seen.add(kq);
      corners.push(q);
    }
  }
  const edges: [number, number][] = [];
  for (let a = 0; a < corners.length; a++)
    for (let b = a + 1; b < corners.length; b++) {
      const d2 = corners[a].reduce((acc, x, k) => acc + sq(x - corners[b][k]), 0);
      if (Math.abs(d2 - edge2) < 1e-6) edges.push([a, b]);
    }
  return { corners, edges };
}
