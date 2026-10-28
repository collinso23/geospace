import type { StructureReading, Vec3, ViewAngles } from '../../shared/protocol';
import { identity, rotatePlane } from '../math/linalg';
import { add3, cross3, dot3, len3, norm3, round, scale3 } from '../math/vec';
import { distN } from '../math/vec';
import type { AnomalyModel } from '../anomalies/spec';
import type { Rng } from '../rng';

/** Projected points closer than this (unit-radius shadow) are indistinguishable. */
export const MERGE_EPS = 0.04;
/** Separation at which a discrete shadow counts as fully clear. */
const CLEAR_SEPARATION = 0.12;
/** Strand separation at which a continuous shadow counts as fully clear. */
const CLEAR_STRANDS = 0.06;
/** Where the pair sits relative to the anomaly's surface, and half its baseline. */
export const PAIR_STANDOFF = 45;
export const PAIR_HALF_BASELINE = 35;

/**
 * Which 3D slice of ℝⁿ the parallax pair sees. Viewing angles rotate the object's
 * hidden directions into view: orbit the pair and the shadow changes; what persists is
 * the object. At (0, 0, 0) the pair sees the first three coordinates unmixed — for many
 * objects a degenerate, overlapping view.
 */
export function viewBasis(n: number, view: ViewAngles): number[][] {
  const r = identity(n);
  for (let k = 3; k < n; k++) {
    const w = 1 / (k - 2); // later hidden directions mix in more gently
    rotatePlane(r, 0, k, view.azimuth * w);
    rotatePlane(r, 1, k, view.elevation * w);
    rotatePlane(r, 2, k, view.roll * w);
  }
  return r.slice(0, 3);
}

/** Where the two scouts hold station for a given view (shared by sim and client gizmo). */
export function pairStations(center: Vec3, radius: number, view: ViewAngles): [Vec3, Vec3] {
  const ce = Math.cos(view.elevation);
  const dir: Vec3 = [ce * Math.sin(view.azimuth), Math.sin(view.elevation), ce * Math.cos(view.azimuth)];
  let side = cross3(dir, [0, 1, 0]);
  side = len3(side) < 1e-6 ? [1, 0, 0] : norm3(side);
  // Roll the baseline around the viewing direction (Rodrigues).
  const c = Math.cos(view.roll), s = Math.sin(view.roll);
  const rolled = add3(add3(scale3(side, c), scale3(cross3(dir, side), s)), scale3(dir, dot3(dir, side) * (1 - c)));
  const mid = add3(center, scale3(dir, radius + PAIR_STANDOFF));
  return [add3(mid, scale3(rolled, PAIR_HALF_BASELINE)), add3(mid, scale3(rolled, -PAIR_HALF_BASELINE))];
}

/** Viewing angles that look at the anomaly from a given position (roll 0). */
export function viewFrom(center: Vec3, from: Vec3): ViewAngles {
  const d = norm3([from[0] - center[0], from[1] - center[1], from[2] - center[2]], [0, 0, 1]);
  return { azimuth: round(Math.atan2(d[0], d[2]), 4), elevation: round(Math.asin(Math.max(-1, Math.min(1, d[1]))), 4), roll: 0 };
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

/**
 * For a continuous object: how close does the trail come to repeating itself at some lag?
 * Lags run as long as the observed window allows (keeping at least 60 samples of overlap),
 * so a slow loop can only be seen to close if it was watched for longer than its period.
 */
export function periodicityResidual(trail: number[][], diameter: number): number {
  const H = trail.length;
  let best = Infinity;
  for (let lag = 10; lag <= H - 60; lag++) {
    let sum = 0, count = 0;
    for (let i = 0; i + lag < H; i += 3) {
      sum += distN(trail[i], trail[i + lag]);
      count++;
    }
    best = Math.min(best, sum / count / diameter);
  }
  return Number.isFinite(best) ? best : 1;
}

const point3 = (pts: number[], i: number): Vec3 => [pts[i * 3], pts[i * 3 + 1], pts[i * 3 + 2]];
const d3 = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

export interface ShadowReading {
  reading: StructureReading;
  /** 0 = parts overlap completely, 1 = everything cleanly separated. */
  clarity: number;
  /** Point indices that merged with another point in this view. */
  merged: number[];
}

/**
 * How clean is this shadow? Cheap enough to run every snapshot for the live preview.
 * Only overlaps the *view* causes count against it: for a continuous object, pass its true
 * trail (`source`, in ℝⁿ, same order as the shadow's points) so that a path which really
 * does retrace itself isn't blamed on the viewing angle.
 */
export function shadowClarity(shadow: Shadow, source?: number[][], sourceScale = 1): { clarity: number; merged: number[]; clusters: number[] } {
  const n = shadow.points.length / 3;
  if (shadow.kind === 'discrete') {
    const parent = Array.from({ length: n }, (_, i) => i);
    const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i])));
    let minDist = Infinity;
    for (let i = 0; i < n; i++)
      for (let j = i + 1; j < n; j++) {
        const d = d3(point3(shadow.points, i), point3(shadow.points, j));
        minDist = Math.min(minDist, d);
        if (d < MERGE_EPS) parent[find(i)] = find(j);
      }
    const clusters = Array.from({ length: n }, (_, i) => find(i));
    const size = new Map<number, number>();
    for (const c of clusters) size.set(c, (size.get(c) ?? 0) + 1);
    const merged = clusters.map((c, i) => ((size.get(c) ?? 0) > 1 ? i : -1)).filter((i) => i >= 0);
    return { clarity: round(Math.min(1, minDist / CLEAR_SEPARATION), 3), merged, clusters };
  }
  // Continuous: how close do strands that are truly apart come in the shadow? (5th percentile)
  const step = Math.max(1, Math.floor(n / 150));
  const gaps: number[] = [];
  for (let i = 0; i < n; i += step) {
    let best = Infinity;
    for (let j = 0; j < n; j += step) {
      if (Math.abs(i - j) < 25) continue;
      if (source && distN(source[i], source[j]) / sourceScale < 0.3) continue; // really close: not the view's doing
      best = Math.min(best, d3(point3(shadow.points, i), point3(shadow.points, j)));
    }
    if (Number.isFinite(best)) gaps.push(best);
  }
  gaps.sort((a, b) => a - b);
  const p5 = gaps.length ? gaps[Math.floor(gaps.length * 0.05)] : 0;
  return { clarity: round(Math.min(1, p5 / CLEAR_STRANDS), 3), merged: [], clusters: [] };
}

/**
 * What the pair can honestly report from this view. Discrete objects are counted *as seen*:
 * points that overlap in the shadow are one point to the instrument. Lengths are true
 * (the pair's parallax gives depth) but only edges whose ends are told apart are measured.
 */
export function readShadow(model: AnomalyModel, shadow: Shadow, quality: number, rng: Rng, windowSamples = Infinity): ShadowReading {
  const s = model.structure();
  const { clarity, merged, clusters } = shadowClarity(shadow, s.kind === 'continuous' ? s.trail : undefined, model.scale);
  const noise = 0.01 * (2 - quality);
  if (s.kind === 'discrete') {
    const seen = new Set<string>();
    const lengths: number[] = [];
    for (const [a, b] of s.edges) {
      const ca = clusters[a], cb = clusters[b];
      if (ca === cb) continue;
      const key = ca < cb ? `${ca}:${cb}` : `${cb}:${ca}`;
      if (seen.has(key)) continue;
      seen.add(key);
      lengths.push(distN(s.vertices[a], s.vertices[b]) * (1 + noise * rng.normal()));
    }
    const mean = lengths.reduce((t, x) => t + x, 0) / Math.max(1, lengths.length);
    const sd = Math.sqrt(lengths.reduce((t, x) => t + (x - mean) ** 2, 0) / Math.max(1, lengths.length));
    const edgeCV = round(sd / Math.max(mean, 1e-9), 4);
    return {
      reading: { kind: 'discrete', vertexCount: new Set(clusters).size, edgeCount: seen.size, edgeCV, regular: edgeCV < 0.05 },
      clarity,
      merged,
    };
  }
  // Only what was watched counts: a loop slower than the watch can't be seen to close.
  const watched = Number.isFinite(windowSamples) ? s.trail.slice(-Math.max(2, Math.floor(windowSamples))) : s.trail;
  const residual = periodicityResidual(watched, 2 * model.scale) + Math.abs(noise * rng.normal());
  return {
    reading: { kind: 'continuous', periodicityResidual: round(residual, 4), nonRepeating: residual > 0.05 },
    clarity,
    merged,
  };
}
