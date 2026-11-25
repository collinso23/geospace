import { forkRng } from '../rng';
import { regularShapes, type RegularShape } from '../shapeNames';
import { RigidShape } from './polytope24';
import type { StructureShape } from './spec';
import { sin, cos } from '../math/strict';

// Shrinking maps (an iterated function system): each map carries a point toward one anchor, to r of
// its distance from it, turned by a twist. Applied at random over and over (the chaos game), the
// points pile up on the one shape the maps make together: m copies of itself, each r the size, with
// detail at every scale (Hutchinson 1981). Where the copies don't overlap it fills exactly
// log m / log(1/r) dimensions (Moran 1946), a dimension that needn't be whole. A still cloud has no
// motion and so no weight: it turns rigidly, as the mirror shapes do.

/** How many points a cloud keeps: enough for detail several copies deep, few enough to cast every snapshot. */
export const CLOUD_POINTS = 3000;
/** Steps thrown away first, while the starting point falls onto the cloud (0.6⁵⁰ is about 10⁻¹¹). */
const SETTLE_STEPS = 50;
/** How many of its points stand in for its body where every pair is compared (the probe's rigidity check). */
const PART_SAMPLE = 64;

/** The base shapes a cloud's maps can shrink toward, by their number in the family (1, 2, 3). */
export const BASE_SHAPE_NAMES = ['simplex', 'cross', 'cube'] as const;

/** The regular shape whose corners are the maps' anchors: 1 a simplex, 2 a cross (orthoplex), 3 a cube, in `dims` dimensions. */
export function baseShape(base: number, dims: number): RegularShape {
  const threes = new Array<number>(Math.max(0, dims - 2)).fill(3);
  const symbol = base === 1 ? [3, ...threes] : base === 2 ? (dims === 2 ? [4] : [...threes, 4]) : [4, ...threes];
  const key = `{${symbol.join(',')}}`;
  const found = regularShapes(dims).find((s) => s.schlafli === key);
  if (!found) throw new Error(`no regular shape ${key} in ${dims}D`);
  return found;
}

/** A cloud's anchors: its base shape's corners, and its edges' midpoints when it has them. */
export function cloudAnchors(params: Record<string, number>): number[][] {
  const shape = baseShape(params.base ?? 1, params.dims ?? 4);
  const corners = shape.vertices();
  if ((params.midpoints ?? 0) !== 1) return corners;
  return [...corners, ...shape.edges().map(([a, b]) => corners[a].map((x, i) => (x + corners[b][i]) / 2))];
}

/** The numbers that shape a cloud (its spins only turn it): one key, so the same numbers always give the same cloud. */
const shapeKey = (p: Record<string, number>) =>
  [p.base ?? 1, p.dims ?? 4, p.ratio ?? 0.4, p.twist1 ?? 0, (p.dims ?? 4) >= 4 ? (p.twist2 ?? 0) : 0, p.midpoints ?? 0].join(',');

/**
 * The chaos game: from the centre, apply a map picked at random, again and again, keeping each point
 * after the first few and which map made it (the copy of the whole it lies in). Seeded by the cloud's
 * numbers, so one object is always one cloud, centred on its own middle.
 */
export function chaosGame(params: Record<string, number>): { points: number[][]; part: number[]; maps: number } {
  const anchors = cloudAnchors(params);
  const n = anchors[0].length;
  const r = params.ratio ?? 0.4;
  const t1 = ((params.twist1 ?? 0) * Math.PI) / 180;
  const t2 = n >= 4 ? ((params.twist2 ?? 0) * Math.PI) / 180 : 0;
  const c1 = cos(t1), s1 = sin(t1), c2 = cos(t2), s2 = sin(t2);
  const rng = forkRng('shrinking-maps', shapeKey(params));
  let x = new Array<number>(n).fill(0);
  const points: number[][] = [];
  const part: number[] = [];
  for (let k = 0; k < SETTLE_STEPS + CLOUD_POINTS; k++) {
    const i = Math.floor(rng.next() * anchors.length);
    const a = anchors[i];
    const y = x.map((xi, j) => xi - a[j]);
    const z = y.slice();
    z[0] = c1 * y[0] - s1 * y[1];
    z[1] = s1 * y[0] + c1 * y[1];
    if (n >= 4) {
      z[2] = c2 * y[2] - s2 * y[3];
      z[3] = s2 * y[2] + c2 * y[3];
    }
    x = a.map((aj, j) => aj + r * z[j]);
    if (k >= SETTLE_STEPS) {
      points.push(x);
      part.push(i);
    }
  }
  const mid = new Array<number>(n).fill(0);
  for (const p of points) for (let j = 0; j < n; j++) mid[j] += p[j] / points.length;
  return { points: points.map((p) => p.map((v, j) => v - mid[j])), part, maps: anchors.length };
}

/** A cloud made by shrinking maps, turning rigidly. Its shadow is a cloud of points; its parts are the first copies. */
export class ShrinkingMaps extends RigidShape {
  /** Which map made each point: the part (first copy) it lies in. */
  private readonly part: number[];
  /** The points that stand in for its body where every pair is compared. */
  private readonly sample: number[];
  /** How many maps, so how many parts. */
  readonly maps: number;
  /** How much each map shrinks: each part's size against the whole's. */
  readonly ratio: number;
  /** Its points at the angles they were last turned to: a tick turns them once, however often they are read. */
  private turned: { t1: number; t2: number; points: number[][] } | null = null;

  constructor(params: Record<string, number>) {
    const cloud = chaosGame(params);
    super(cloud.points, params.omega1 ?? 0.27, params.omega2 ?? 0.19, 0, 0, []);
    this.part = cloud.part;
    this.maps = cloud.maps;
    this.ratio = params.ratio ?? 0.4;
    const every = Math.floor(cloud.points.length / PART_SAMPLE);
    this.sample = Array.from({ length: PART_SAMPLE }, (_, i) => i * every);
  }

  protected override vertices(): number[][] {
    const [t1, t2] = this.state();
    if (this.turned && this.turned.t1 === t1 && this.turned.t2 === t2) return this.turned.points;
    const points = super.vertices();
    this.turned = { t1, t2, points };
    return points;
  }

  /** A fixed sample of its points: turning keeps their distances, as it keeps every point's. */
  override parts(): number[][] {
    const all = this.vertices();
    return this.sample.map((i) => all[i]);
  }

  override structure(): StructureShape {
    return { kind: 'cloud', points: this.vertices(), part: this.part, parts: this.maps, ratio: this.ratio };
  }
}
