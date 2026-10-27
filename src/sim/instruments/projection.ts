import type { StructureReading, Vec3 } from '../../shared/protocol';
import { identity, rotatePlane } from '../math/linalg';
import { distN, round } from '../math/vec';
import type { AnomalyModel } from '../anomalies/spec';
import type { Rng } from '../rng';

/**
 * The 3D subspace a parallax pair sees depends on the pair's baseline orientation:
 * move the ships and the shadow changes; what persists is the object.
 * Returns 3 rows of an n×n rotation (rows = projection axes in object coordinates).
 */
export function projectionBasis(n: number, baselineDir: Vec3): number[][] {
  const alpha = Math.atan2(baselineDir[2], baselineDir[0]);
  const beta = Math.asin(Math.max(-1, Math.min(1, baselineDir[1]))) + 0.4;
  const r = identity(n);
  rotatePlane(r, 0, 3 % n, alpha);
  rotatePlane(r, 1, n - 1, beta);
  rotatePlane(r, 2, 3 % n, alpha * 0.6 + 0.3);
  rotatePlane(r, 0, 2, 0.5);
  return r.slice(0, 3);
}

export interface Shadow {
  kind: 'discrete' | 'continuous';
  points: number[];
  edges?: number[];
}

/** Project the object's current structure through a basis, normalized to unit radius. */
export function castShadow(model: AnomalyModel, basis: number[][]): Shadow {
  const s = model.structure();
  const project = (p: number[]): number[] =>
    basis.map((row) => {
      let acc = 0;
      for (let i = 0; i < row.length; i++) acc += row[i] * (p[i] - model.center[i]);
      return round(acc / model.scale, 4);
    });
  if (s.kind === 'discrete') {
    return { kind: 'discrete', points: s.vertices.flatMap(project), edges: s.edges.flat() };
  }
  return { kind: 'continuous', points: s.trail.flatMap(project) };
}

/** For a continuous object: how close does the trail come to repeating itself at some lag? */
export function periodicityResidual(trail: number[][], diameter: number): number {
  const H = trail.length;
  let best = Infinity;
  for (let lag = 10; lag <= Math.floor(H / 2); lag++) {
    let sum = 0, count = 0;
    for (let i = 0; i + lag < H; i += 5) {
      sum += distN(trail[i], trail[i + lag]);
      count++;
    }
    best = Math.min(best, sum / count / diameter);
  }
  return best;
}

export function measureStructure(model: AnomalyModel, quality: number, rng: Rng): StructureReading {
  const s = model.structure();
  const noise = 0.01 * (2 - quality);
  if (s.kind === 'discrete') {
    const lengths = s.edges.map(([a, b]) => distN(s.vertices[a], s.vertices[b]) * (1 + noise * rng.normal()));
    const mean = lengths.reduce((t, x) => t + x, 0) / lengths.length;
    const sd = Math.sqrt(lengths.reduce((t, x) => t + (x - mean) ** 2, 0) / lengths.length);
    const edgeCV = round(sd / mean, 4);
    return { kind: 'discrete', vertexCount: s.vertices.length, edgeCount: s.edges.length, edgeCV, regular: edgeCV < 0.05 };
  }
  const residual = periodicityResidual(s.trail, 2 * model.scale) + Math.abs(noise * rng.normal());
  return { kind: 'continuous', periodicityResidual: round(residual, 4), nonRepeating: residual > 0.05 };
}
