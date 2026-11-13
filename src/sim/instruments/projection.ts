import type { StructureReading, Vec3, ViewAngles } from '../../shared/protocol';
import { identity, rotatePlane } from '../math/linalg';
import { add3, cross3, dot3, len3, norm3, round, scale3 } from '../math/vec';
import { distN } from '../math/vec';
import type { AnomalyModel } from '../anomalies/spec';
import type { Rng } from '../rng';
import { shapeFacts } from '../shapeNames';

/** Projected points closer than this (unit-radius shadow) are indistinguishable. */
export const MERGE_EPS = 0.04;
/** On the clarity meter, a view this clear or clearer counts as clear: shapes and paths alike. */
export const CLEAR = 0.8;
/** A moving path must be watched this long before it can be trusted to have shown whether it returns. */
export const WATCH_SECONDS = 50;
/** A path whose closest self-repeat is over this never repeats; at or under it, it closes. */
export const REPEAT_LINE = 0.05;
/** The pair's error on a path's closest self-repeat never exceeds this many σ (σ = 0.01·(2 − quality)). */
export const NOISE_BOUND = 3;
/**
 * The raw spacing that reads as 100% on the meter, per family (rigid or flowing — which the
 * shadow itself shows). Tuned with scripts/clarity-survey.ts so that about one random view in
 * three reaches CLEAR, for every object the sector draws alike.
 */
const RIGID_FULL = 2.74;
const PATH_FULL = 0.525;
/** Where the pair sits relative to the anomaly's surface, and half its baseline. */
export const PAIR_STANDOFF = 45;
export const PAIR_HALF_BASELINE = 35;

const TAU = Math.PI * 2;
const wrap = (a: number) => round(((a % TAU) + TAU) % TAU, 4);

/** Azimuth and roll within one turn, elevation short of straight up or down. */
export function normalizeView(v: ViewAngles): ViewAngles {
  return { azimuth: wrap(v.azimuth), elevation: round(Math.max(-1.4, Math.min(1.4, v.elevation)), 4), roll: wrap(v.roll) };
}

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

/**
 * A sighting's view basis: the view's angles, through the sighting's own hidden orientation
 * (`frame`, n×n orthogonal). Every sighting is turned its own way in its space, as anything in
 * space is, so the same angles show each one differently.
 */
export function sightingBasis(frame: number[][], view: ViewAngles): number[][] {
  const v = viewBasis(frame.length, view);
  return v.map((row) => frame[0].map((_, j) => row.reduce((acc, x, k) => acc + x * frame[k][j], 0)));
}

/**
 * Whether a view of a sighting is clear now (the meter at CLEAR or more): the same answer as
 * `viewClarityOf`, found faster for a cloud, which is clear exactly when none of its parts meet, so
 * the search stops at the first place they do (the check at spawn asks it of many views).
 */
export function viewIsClear(model: AnomalyModel, frame: number[][], view: ViewAngles): boolean {
  const s = model.structure();
  if (s.kind !== 'cloud') return viewClarityOf(model, frame, view).clarity >= CLEAR;
  const shadow = castShadow(model, sightingBasis(frame, view));
  return !partsMeet(shadow.points, s.part);
}

/** Do two points of different parts stand closer than the merge distance? On a grid of cells that wide, stopping at the first pair. */
function partsMeet(points: readonly number[], part: readonly number[]): boolean {
  const n = points.length / 3;
  const cell = MERGE_EPS;
  const side = Math.ceil(2.2 / cell) + 2;
  const half = Math.floor(side / 2);
  const at = (v: number) => Math.min(side - 2, Math.max(1, Math.floor(v / cell) + half));
  const cellOf = new Int32Array(n);
  const count = new Int32Array(side * side * side + 1);
  for (let i = 0; i < n; i++) {
    const c = (at(points[i * 3]) * side + at(points[i * 3 + 1])) * side + at(points[i * 3 + 2]);
    cellOf[i] = c;
    count[c + 1]++;
  }
  for (let c = 0; c < side * side * side; c++) count[c + 1] += count[c];
  const order = new Int32Array(n);
  const fill = count.slice(0, side * side * side);
  for (let i = 0; i < n; i++) order[fill[cellOf[i]]++] = i;
  const merge2 = MERGE_EPS * MERGE_EPS;
  const meet = (i: number, j: number) =>
    part[i] !== part[j] && (points[i * 3] - points[j * 3]) ** 2 + (points[i * 3 + 1] - points[j * 3 + 1]) ** 2 + (points[i * 3 + 2] - points[j * 3 + 2]) ** 2 < merge2;
  const forward: number[] = [];
  for (let dx = -1; dx <= 1; dx++)
    for (let dy = -1; dy <= 1; dy++)
      for (let dz = -1; dz <= 1; dz++) {
        const d = (dx * side + dy) * side + dz;
        if (d > 0) forward.push(d);
      }
  for (let i = 0; i < n; i++) {
    const c = cellOf[i];
    for (let q = count[c]; q < count[c + 1]; q++) if (order[q] > i && meet(i, order[q])) return true;
    for (const d of forward) for (let q = count[c + d]; q < count[c + d + 1]; q++) if (meet(i, order[q])) return true;
  }
  return false;
}

/** How clear a view of a sighting is now, as the meter shows it, and whether its shadow shows points or a path. */
export function viewClarityOf(model: AnomalyModel, frame: number[][], view: ViewAngles): { clarity: number; kind: Shadow['kind'] } {
  const s = model.structure();
  const shadow = castShadow(model, sightingBasis(frame, view));
  return { clarity: shadowClarity(shadow, s.kind === 'continuous' ? s.trail : undefined, model.scale).clarity, kind: shadow.kind };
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
  kind: 'discrete' | 'continuous' | 'cloud';
  points: number[];
  edges?: number[];
  /** A cloud's parts, one per point: hidden, so it never leaves the sim (`seenShadow` drops it). */
  part?: number[];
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
  if (s.kind === 'cloud') {
    // Thousands of points: one flat array, rounded exactly as `project` rounds.
    const out = new Array<number>(s.points.length * 3);
    for (let i = 0; i < s.points.length; i++) {
      const p = s.points[i];
      for (let r = 0; r < 3; r++) {
        const row = basis[r];
        let acc = 0;
        for (let j = 0; j < row.length; j++) acc += row[j] * (p[j] - model.center[j]);
        out[i * 3 + r] = round(acc / model.scale, 4);
      }
    }
    return { kind: 'cloud', points: out, part: s.part };
  }
  return { kind: 'continuous', points: s.trail.flatMap(project) };
}

/**
 * For a continuous object: how close does the trail come to repeating itself at some lag?
 * Lags run as long as the observed window allows (keeping at least 60 samples of overlap),
 * so a slow loop can only be seen to close if it was watched for longer than its period.
 * `blur`: distances the observer can't resolve, which count as none at all.
 */
export function periodicityResidual(trail: number[][], diameter: number, blur = 0): number {
  const H = trail.length;
  let best = Infinity;
  for (let lag = 10; lag <= H - 60; lag++) {
    let sum = 0, count = 0;
    for (let i = 0; i + lag < H; i += 3) {
      sum += Math.max(0, distN(trail[i], trail[i + lag]) - blur);
      count++;
    }
    best = Math.min(best, sum / count / diameter);
  }
  return Number.isFinite(best) ? best : 1;
}

const point3 = (pts: number[], i: number): Vec3 => [pts[i * 3], pts[i * 3 + 1], pts[i * 3 + 2]];
const d3 = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** How far the shadow's points spread from their middle (root mean square). */
function spread(pts: number[]): number {
  const n = pts.length / 3;
  const c = [0, 1, 2].map((k) => {
    let s = 0;
    for (let i = 0; i < n; i++) s += pts[i * 3 + k];
    return s / n;
  });
  let s = 0;
  for (let i = 0; i < n; i++) s += (pts[i * 3] - c[0]) ** 2 + (pts[i * 3 + 1] - c[1]) ** 2 + (pts[i * 3 + 2] - c[2]) ** 2;
  return Math.sqrt(s / n);
}

export interface ShadowReading {
  reading: StructureReading;
  /** 0 = parts overlap completely, 1 = everything cleanly separated. */
  clarity: number;
  /** Point indices that merged with another point in this view. */
  merged: number[];
  /** For each point, the stack it falls in (discrete only): see `seenShadow`. */
  clusters: number[];
  /**
   * A flow whose reading sits within the pair's error above the line: its true closest self-repeat
   * could be on either side, so whether it returns is too close to call from this reading.
   */
  closeCall: boolean;
}

/** A shadow as the observer sees it. `stacked`: the seen points that hide more than one of the object's. */
export interface SeenShadow extends Shadow {
  stacked: number[];
}

/**
 * The shadow as an observer can see it, and all that ever leaves the sim. Points that
 * overlap from this view arrive as one (at their middle); edges are re-pointed to them, and
 * edges inside a stack or seen twice drop out, so the counts are the ones the pair reads.
 * Continuous shadows pass through unchanged. A cloud's points all pass, without which part each is
 * in; `stacked` (from `shadowClarity`'s `merged`) marks where its parts meet.
 */
export function seenShadow(shadow: Shadow, clusters: number[], stacked: number[] = []): SeenShadow {
  if (shadow.kind === 'cloud') return { kind: 'cloud', points: shadow.points, stacked };
  if (shadow.kind !== 'discrete') return { kind: shadow.kind, points: shadow.points, stacked: [] };
  const index = new Map<number, number>();
  const members: number[][] = [];
  clusters.forEach((root, i) => {
    let k = index.get(root);
    if (k === undefined) {
      k = members.length;
      index.set(root, k);
      members.push([]);
    }
    members[k].push(i);
  });
  const points = members.flatMap((m) => [0, 1, 2].map((c) => round(m.reduce((s, i) => s + shadow.points[i * 3 + c], 0) / m.length, 4)));
  const seen = new Set<string>();
  const edges: number[] = [];
  const e = shadow.edges ?? [];
  for (let k = 0; k < e.length; k += 2) {
    const a = index.get(clusters[e[k]])!, b = index.get(clusters[e[k + 1]])!;
    if (a === b) continue;
    const key = a < b ? `${a}:${b}` : `${b}:${a}`;
    if (seen.has(key)) continue;
    seen.add(key);
    edges.push(a, b);
  }
  return { kind: 'discrete', points, edges, stacked: members.flatMap((m, k) => (m.length > 1 ? [k] : [])) };
}

/** Cast a shadow and keep only what the view shows. */
export function castSeen(model: AnomalyModel, basis: number[][]): SeenShadow {
  const shadow = castShadow(model, basis);
  if (shadow.kind === 'continuous') return seenShadow(shadow, []);
  const c = shadowClarity(shadow);
  return seenShadow(shadow, c.clusters, c.merged);
}

/**
 * Where a cloud's parts come near one another in its shadow: the closest two points of different
 * parts (as far as twice the merge distance; anything farther counts as that), every point within the
 * merge distance of another part (where parts meet), and how many parts are seen, parts that meet
 * counting as one. On a fixed grid of cells twice the merge distance wide (a shadow has unit radius),
 * each pair of neighbouring cells compared once, so it is linear in the points.
 */
export function cloudGap(points: readonly number[], part: readonly number[]): { gap: number; stacked: number[]; partsSeen: number } {
  const n = points.length / 3;
  const cell = 2 * MERGE_EPS;
  // Cells across the unit ball and a margin, so every neighbour of a point's cell is on the grid.
  const side = Math.ceil(2.2 / cell) + 2;
  const half = Math.floor(side / 2);
  const at = (v: number) => Math.min(side - 2, Math.max(1, Math.floor(v / cell) + half));
  const cellOf = new Int32Array(n);
  const count = new Int32Array(side * side * side + 1);
  for (let i = 0; i < n; i++) {
    const c = (at(points[i * 3]) * side + at(points[i * 3 + 1])) * side + at(points[i * 3 + 2]);
    cellOf[i] = c;
    count[c + 1]++;
  }
  for (let c = 0; c < side * side * side; c++) count[c + 1] += count[c];
  const order = new Int32Array(n);
  const fill = count.slice(0, side * side * side);
  for (let i = 0; i < n; i++) order[fill[cellOf[i]]++] = i;
  const labels = part.reduce((m, p) => Math.max(m, p), 0) + 1;
  const parent = Array.from({ length: labels }, (_, i) => i);
  const find = (a: number): number => (parent[a] === a ? a : (parent[a] = find(parent[a])));
  const near = new Uint8Array(n);
  let gap2 = cell * cell;
  const merge2 = MERGE_EPS * MERGE_EPS;
  const compare = (i: number, j: number) => {
    if (part[j] === part[i]) return;
    const d2 = (points[i * 3] - points[j * 3]) ** 2 + (points[i * 3 + 1] - points[j * 3 + 1]) ** 2 + (points[i * 3 + 2] - points[j * 3 + 2]) ** 2;
    if (d2 < gap2) gap2 = d2;
    if (d2 < merge2) {
      near[i] = 1;
      near[j] = 1;
      parent[find(part[i])] = find(part[j]);
    }
  };
  // Half the neighbours (each pair of cells once): the cell itself, then the 13 that come after it.
  const forward: number[] = [];
  for (let dx = -1; dx <= 1; dx++)
    for (let dy = -1; dy <= 1; dy++)
      for (let dz = -1; dz <= 1; dz++) {
        const d = (dx * side + dy) * side + dz;
        if (d > 0) forward.push(d);
      }
  for (let c = 0; c < side * side * side; c++) {
    const a0 = count[c], a1 = count[c + 1];
    if (a0 === a1) continue;
    for (let p = a0; p < a1; p++) for (let q = p + 1; q < a1; q++) compare(order[p], order[q]);
    for (const d of forward) {
      const b0 = count[c + d], b1 = count[c + d + 1];
      for (let p = a0; p < a1; p++) for (let q = b0; q < b1; q++) compare(order[p], order[q]);
    }
  }
  const stacked: number[] = [];
  for (let i = 0; i < n; i++) if (near[i]) stacked.push(i);
  const roots = new Set(part.map((p) => find(p)));
  return { gap: Math.sqrt(gap2), stacked, partsSeen: roots.size };
}

/**
 * How clean is this shadow? Cheap enough to run every snapshot for the live preview.
 * Measured against the shadow's own spacing, so the same reading means the same for a
 * 5-point shape and a 24-point one, and the meter says nothing about which object it is:
 *  · rigid: the closest pair, against the spacing that many points would have in that much room;
 *  · flowing: the closest strands (5th percentile), against the typical gap between strands.
 * Only overlaps the *view* causes count against it: for a continuous object, pass its true
 * trail (`source`, in ℝⁿ, same order as the shadow's points) so that a path which really
 * does retrace itself isn't blamed on the viewing angle.
 * `strandGap`: the typical gap between strands (continuous only), in shadow units.
 */
export function shadowClarity(
  shadow: Shadow,
  source?: number[][],
  sourceScale = 1,
): { clarity: number; merged: number[]; clusters: number[]; strandGap: number; partsSeen?: number } {
  const n = shadow.points.length / 3;
  if (shadow.kind === 'cloud') {
    // A cloud: how far apart its parts stand. Apart (no two closer than the merge distance), it is
    // clear, clearer the wider the gap; where parts meet, the share of points standing clear of every
    // other part, kept under the clear line, so the meter still warms and cools while they overlap.
    const { gap, stacked, partsSeen } = cloudGap(shadow.points, shadow.part ?? []);
    const clarity = stacked.length
      ? Math.min(CLEAR - 0.001, round(CLEAR * (1 - stacked.length / Math.max(n, 1)), 3))
      : round(CLEAR + (1 - CLEAR) * Math.min(1, (gap - MERGE_EPS) / MERGE_EPS), 3);
    return { clarity, merged: stacked, clusters: [], strandGap: 0, partsSeen };
  }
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
    const spacing = (minDist * Math.sqrt(size.size)) / Math.max(spread(shadow.points), 1e-9);
    return { clarity: round(Math.min(1, spacing / RIGID_FULL), 3), merged, clusters, strandGap: 0 };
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
  const median = gaps.length ? gaps[Math.floor(gaps.length * 0.5)] : 0;
  const clarity = median > 0 ? round(Math.min(1, p5 / median / PATH_FULL), 3) : 0;
  return { clarity, merged: [], clusters: [], strandGap: median };
}

/**
 * What the pair can honestly report from this view. Discrete objects are counted *as seen*:
 * points that overlap in the shadow are one point to the instrument, standing where the first of
 * them stands. Lengths are true (the pair's parallax gives depth), but only between corners told
 * apart: the edges' lengths, whether every corner has the same edges, and every distance between
 * corners. Doubt lives in what the view hides (overlap, crowding), which the grade says.
 * A cloud's parts are counted as seen too, parts that meet as one. Where every part stands apart,
 * none can hide in another, and parts seen apart are apart in truth (a shadow never moves points
 * apart): the pair reads their true size, and the dimension the cloud fills follows exactly.
 */
export function readShadow(model: AnomalyModel, shadow: Shadow, quality: number, rng: Rng, windowSamples = Infinity): ShadowReading {
  const s = model.structure();
  const { clarity, merged, clusters, strandGap, partsSeen } = shadowClarity(shadow, s.kind === 'continuous' ? s.trail : undefined, model.scale);
  if (s.kind === 'cloud') {
    const parts = partsSeen ?? 0;
    const apart = merged.length === 0;
    return {
      reading: {
        kind: 'cloud',
        parts,
        apart,
        partSize: apart ? round(s.ratio, 3) : null,
        dimension: apart ? round(Math.log(parts) / Math.log(1 / s.ratio), 2) : null,
      },
      clarity,
      merged,
      clusters,
      closeCall: false,
    };
  }
  const noise = 0.01 * (2 - quality);
  if (s.kind === 'discrete') {
    const index = new Map<number, number>();
    const corners: number[][] = [];
    clusters.forEach((c, i) => {
      if (index.has(c)) return;
      index.set(c, corners.length);
      corners.push(s.vertices[i]);
    });
    const seen = new Set<string>();
    const edges: [number, number][] = [];
    const lengths: number[] = [];
    for (const [a, b] of s.edges) {
      const ca = index.get(clusters[a])!, cb = index.get(clusters[b])!;
      if (ca === cb) continue;
      const key = ca < cb ? `${ca}:${cb}` : `${cb}:${ca}`;
      if (seen.has(key)) continue;
      seen.add(key);
      edges.push([ca, cb]);
      lengths.push(distN(s.vertices[a], s.vertices[b]));
    }
    const mean = lengths.reduce((t, x) => t + x, 0) / Math.max(1, lengths.length);
    const sd = Math.sqrt(lengths.reduce((t, x) => t + (x - mean) ** 2, 0) / Math.max(1, lengths.length));
    const facts = shapeFacts(corners, edges);
    return {
      reading: {
        kind: 'discrete',
        vertexCount: corners.length,
        edgeCount: edges.length,
        edgeCV: round(sd / Math.max(mean, 1e-9), 4),
        regular: facts.lengths.length === 1,
        lengths: facts.lengths,
        sameCorners: facts.sameCorners,
        spectrum: facts.spectrum,
      },
      clarity,
      merged,
      clusters,
      closeCall: false,
    };
  }
  // Only what was watched counts: a loop slower than the watch can't be seen to close.
  const keep = Number.isFinite(windowSamples) ? Math.max(2, Math.floor(windowSamples)) : s.trail.length;
  // Where strands stand clear, the pair follows the path and tells a true return from a near
  // miss. Where they crowd, it can follow a neighbouring strand instead: the more they crowd,
  // the more a near miss looks like a return. A crowded view can only make a path seem to close.
  let residual: number;
  if (clarity >= CLEAR) residual = periodicityResidual(s.trail.slice(-keep), 2 * model.scale);
  else {
    const seen: number[][] = [];
    for (let i = Math.max(0, s.trail.length - keep); i < s.trail.length; i++) seen.push(point3(shadow.points, i));
    residual = periodicityResidual(seen, 2, strandGap * (1 - clarity / CLEAR));
  }
  // The pair's error only ever adds to how far the path seems from repeating, and never by more than
  // NOISE_BOUND σ. So a reading at or under the line is truly under it, one above the band is truly
  // above it, and one in between is a close call.
  residual += Math.min(NOISE_BOUND, Math.abs(rng.normal())) * noise;
  return {
    reading: { kind: 'continuous', periodicityResidual: round(residual, 4), nonRepeating: residual > REPEAT_LINE },
    clarity,
    merged,
    clusters,
    closeCall: residual > REPEAT_LINE && residual - NOISE_BOUND * noise <= REPEAT_LINE,
  };
}
