import { wythoff } from './anomalies/mirrors';
import { sq, powInt } from './math/strict';

// Names for shapes, only where a shape truly has one: the regular shapes, in every dimension. A
// regular shape is made by mirrors set at the angles of its Schläfli symbol, so one construction
// (Wythoff's, `anomalies/mirrors.ts`) gives them all. Every dimension above four has exactly three
// (Schläfli, 1852): the simplex, the cross (orthoplex) and the cube. Anything else is described by
// what was measured, never named from a guess.

/** One regular shape: its name, its symbol, its counts and (on demand) its corners. */
export interface RegularShape {
  name: string;
  /** Another real name for it (the Greek one above four dimensions). */
  alias?: string;
  schlafli: string;
  k: number;
  V: number;
  E: number;
  faces?: number;
  cells?: number;
  vertices(): number[][];
  edges(): [number, number][];
  /** The distinct distances between its corners, over its edge (see `distanceSpectrum`). */
  spectrum(): number[];
}

/** What a set of corners and edges shows: the measured facts a name is checked against. */
export interface ShapeFacts {
  /** How many directions the corners span. */
  k: number;
  V: number;
  E: number;
  /** The distinct edge lengths, over the shortest (one entry when every edge is equal). */
  lengths: number[];
  /** Every corner has the same number of edges, of the same lengths. */
  sameCorners: boolean;
  /** The distinct distances between corners, over the shortest edge. */
  spectrum: number[];
}

const POLYGONS = ['', '', '', 'triangle', 'square', 'pentagon', 'hexagon', 'heptagon', 'octagon', 'nonagon', 'decagon', 'hendecagon', 'dodecagon'];
const SOLIDS: [string, number[], number][] = [
  ['tetrahedron', [3, 3], 4],
  ['cube', [4, 3], 6],
  ['octahedron', [3, 4], 8],
  ['dodecahedron', [5, 3], 12],
  ['icosahedron', [3, 5], 20],
];
const FOUR_D: [string, number[], number, number][] = [
  ['5-cell', [3, 3, 3], 10, 5],
  ['tesseract', [4, 3, 3], 24, 8],
  ['16-cell', [3, 3, 4], 32, 16],
  ['24-cell', [3, 4, 3], 96, 24],
  ['600-cell', [3, 3, 5], 1200, 600],
  ['120-cell', [5, 3, 3], 720, 120],
];
const GREEK: Record<'simplex' | 'cube' | 'orthoplex', Record<number, string>> = {
  simplex: { 5: 'hexateron', 6: 'heptapeton', 7: 'octaexon', 8: 'enneazetton' },
  cube: { 5: 'penteract', 6: 'hexeract', 7: 'hepteract', 8: 'octeract' },
  orthoplex: { 5: 'pentacross', 6: 'hexacross', 7: 'heptacross', 8: 'octacross' },
};

const choose = (n: number, r: number): number => {
  let out = 1;
  for (let i = 1; i <= r; i++) out = (out * (n - r + i)) / i;
  return Math.round(out);
};

function shape(name: string, angles: number[], counts: { faces?: number; cells?: number }, alias?: string): RegularShape {
  const r = wythoff(angles, angles.map((_, i) => i === 0).concat(false));
  if ('problem' in r) throw new Error(`${name}: ${r.problem}`);
  let spec: number[] | null = null;
  return {
    name,
    ...(alias ? { alias } : {}),
    schlafli: `{${angles.join(',')}}`,
    k: angles.length + 1,
    V: r.corners.length,
    E: r.edges.length,
    ...counts,
    vertices: () => r.corners.map((p) => [...p]),
    edges: () => r.edges.map(([a, b]) => [a, b]),
    spectrum: () => (spec ??= distanceSpectrum(r.corners, r.edges)),
  };
}

const cache = new Map<number, RegularShape[]>();

/** The regular shapes in k dimensions (2 to 8: what the sensor can hear). */
export function regularShapes(k: number): RegularShape[] {
  const hit = cache.get(k);
  if (hit) return hit;
  let out: RegularShape[] = [];
  if (k === 2) out = POLYGONS.flatMap((name, n) => (name ? [shape(name, [n], { faces: 1 })] : []));
  else if (k === 3) out = SOLIDS.map(([name, angles, faces]) => shape(name, angles, { faces }));
  else if (k === 4) out = FOUR_D.map(([name, angles, faces, cells]) => shape(name, angles, { faces, cells }));
  else if (k >= 5 && k <= 8) {
    const threes = new Array<number>(k - 2).fill(3);
    out = [
      shape(`${k}-simplex`, [3, ...threes], { faces: choose(k + 1, 3), cells: choose(k + 1, 4) }, GREEK.simplex[k]),
      shape(`${k}-cube`, [4, ...threes], { faces: powInt(2, k - 2) * choose(k, 2), cells: powInt(2, k - 3) * choose(k, 3) }, GREEK.cube[k]),
      shape(`${k}-orthoplex`, [...threes, 4], { faces: 8 * choose(k, 3), cells: 16 * choose(k, 4) }, GREEK.orthoplex[k]),
    ];
  }
  cache.set(k, out);
  return out;
}

const dist = (a: number[], b: number[]) => Math.sqrt(a.reduce((s, x, i) => s + sq(x - b[i]), 0));

/** Sorted values merged where they differ by less than a hair, each kept to 3 decimals. */
function distinct(values: number[]): number[] {
  const sorted = [...values].sort((a, b) => a - b);
  const out: number[] = [];
  let group: number[] = [];
  const flush = () => {
    if (group.length) out.push(Math.round((group.reduce((s, x) => s + x, 0) / group.length) * 1000) / 1000);
    group = [];
  };
  for (const v of sorted) {
    if (group.length && v - group[0] > 1e-4 * Math.max(1, v)) flush();
    group.push(v);
  }
  flush();
  return out;
}

/** The unit lengths are measured in: the shortest edge, or the closest pair when there are no edges. */
function unitOf(vertices: number[][], edges: readonly (readonly [number, number])[]): number {
  let unit = Infinity;
  for (const [a, b] of edges) unit = Math.min(unit, dist(vertices[a], vertices[b]));
  if (Number.isFinite(unit) && unit > 0) return unit;
  for (let a = 0; a < vertices.length; a++) for (let b = a + 1; b < vertices.length; b++) unit = Math.min(unit, dist(vertices[a], vertices[b]));
  return Number.isFinite(unit) && unit > 0 ? unit : 1;
}

/**
 * Every distinct distance between two corners, over the shortest edge: the shape's fingerprint. Taken
 * over all pairs, so it doesn't depend on which corner is first. Counts alone can collide (the
 * truncated tesseract and the 8-8 duoprism both have 64 corners and 128 edges); this doesn't.
 */
export function distanceSpectrum(vertices: number[][], edges: readonly (readonly [number, number])[] = []): number[] {
  const unit = unitOf(vertices, edges);
  const all: number[] = [];
  for (let a = 0; a < vertices.length; a++) for (let b = a + 1; b < vertices.length; b++) all.push(dist(vertices[a], vertices[b]) / unit);
  return distinct(all);
}

/** How many directions some points span about their centre. */
export function spanOf(points: number[][]): number {
  if (!points.length) return 0;
  const n = points[0].length;
  const c = new Array<number>(n).fill(0);
  for (const p of points) p.forEach((v, i) => (c[i] += v / points.length));
  const scale = Math.max(1e-12, ...points.map((p) => dist(p, c)));
  const basis: number[][] = [];
  for (const p of points) {
    let v = p.map((x, i) => (x - c[i]) / scale);
    for (const b of basis) {
      const t = v.reduce((s, x, i) => s + x * b[i], 0);
      v = v.map((x, i) => x - t * b[i]);
    }
    const l = Math.sqrt(v.reduce((s, x) => s + x * x, 0));
    if (l > 1e-6) basis.push(v.map((x) => x / l));
    if (basis.length === n) break;
  }
  return basis.length;
}

/** What some corners and edges show: span, counts, edge lengths, whether every corner is alike, and the spectrum. */
export function shapeFacts(vertices: number[][], edges: readonly (readonly [number, number])[]): ShapeFacts {
  const unit = unitOf(vertices, edges);
  const lens = edges.map(([a, b]) => dist(vertices[a], vertices[b]) / unit);
  const lengths = distinct(lens);
  const group = (l: number) => lengths.findIndex((x) => Math.abs(x - l) < 1e-3 * Math.max(1, l));
  const around: number[][] = vertices.map(() => []);
  edges.forEach(([a, b], i) => {
    const g = group(lens[i]);
    around[a].push(g);
    around[b].push(g);
  });
  const corner = around.map((gs) => gs.sort((x, y) => x - y).join(','));
  return {
    k: spanOf(vertices),
    V: vertices.length,
    E: edges.length,
    lengths,
    sameCorners: corner.every((c) => c === corner[0]),
    spectrum: distanceSpectrum(vertices, edges),
  };
}

const sameSpectrum = (a: readonly number[], b: readonly number[]) =>
  a.length === b.length && a.every((x, i) => Math.abs(x - b[i]) <= 2e-3 * Math.max(1, x));

/**
 * The regular shape these facts show, or null. Every check must hold: the counts, a single edge
 * length, every corner alike, and the same distances between corners. So a name is never a guess.
 */
export function nameShape(f: ShapeFacts): RegularShape | null {
  if (f.lengths.length !== 1 || !f.sameCorners) return null;
  return regularShapes(f.k).find((s) => s.V === f.V && s.E === f.E && sameSpectrum(s.spectrum(), f.spectrum)) ?? null;
}
