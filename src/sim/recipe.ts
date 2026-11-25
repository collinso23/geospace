import type { GeneratorId } from './anomalies/spec';
import { driveKey, pairKey, pairsOf, triadKey, triadsOf } from './anomalies/triad';
import type { FlowWant } from './flowJudge';
import { familyOf, numbersInUse, type FamilyId } from './ruleFamilies';
import type { Rng } from './rng';
import { POW10 } from './math/strict';

// A sector's recipe: the kinds of object it draws, each a rule family with, for each of its numbers,
// a value or a range on that number's grid. Every sighting of one object shares its numbers, and "the
// same object" is the same family with the same numbers.

/** One kind of object a sector draws. */
export interface RecipeEntry {
  /** What it is, in plain words (the lab's menus). */
  label: string;
  family: FamilyId;
  /** How often it is drawn against the others, once each has appeared. */
  weight: number;
  /** How big it appears at its standard size. */
  radius: number;
  /** A fixed value, or a range drawn on the number's grid (its step), for each number in use. */
  numbers: Record<string, number | readonly [number, number]>;
  /** Hard to read even at its best view: the check at spawn lets it be. */
  hard?: boolean;
  /** A flow that must be this at every moment it could be watched, read cleanly by every instrument (src/sim/flowJudge.ts). */
  want?: FlowWant;
  /** Its fallback when no draw passes the check at spawn, and its object as placed by hand (otherwise each range's middle). */
  base?: Readonly<Record<string, number>>;
  /** How many times its numbers may be drawn again before it falls back (otherwise 8). */
  redraws?: number;
  /** The share of random views that must be clear (otherwise one is enough). */
  clearShare?: readonly [number, number];
  /** How many random views the check at spawn tries (otherwise 24): more, where its share must be measured closely. */
  clearViews?: number;
  /** The reach of its motion's mean energy over the next ten minutes, which what it weighs follows (with `want` only). */
  energy?: readonly [number, number];
}

export type Recipe = readonly RecipeEntry[];

/** How many decimals a step needs: 0.005 → 3, 0.5 → 1, 1 → 0 (the fewest d with step ≥ 10^-d, by exact powers of ten). */
const decimals = (step: number) => {
  let d = 0;
  while (d < 22 && step * POW10[d] < 1 - 1e-9) d++;
  return d;
};

/** A value on a number's grid. */
export const onGrid = (v: number, step: number) => Number((Math.round(v / step) * step).toFixed(decimals(step)));

/** A number's grid step in its family. */
function stepOf(family: FamilyId, key: string): number {
  return familyOf(family)?.numbers.find((x) => x.key === key)?.step ?? 0.001;
}

/** The entry's own object as placed by hand: its base numbers, or each range at its middle, on its grid. */
export function baseNumbers(e: RecipeEntry): Record<string, number> {
  if (e.base) return { ...e.base };
  return Object.fromEntries(Object.entries(e.numbers).map(([k, v]) => [k, typeof v === 'number' ? v : onGrid((v[0] + v[1]) / 2, stepOf(e.family, k))]));
}

/** One object's numbers: each range drawn on its grid, in the entry's own order. */
export function drawNumbers(e: RecipeEntry, rng: Rng): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(e.numbers)) {
    if (typeof v === 'number') {
      out[k] = v;
      continue;
    }
    const step = stepOf(e.family, k);
    const count = Math.round((v[1] - v[0]) / step) + 1;
    out[k] = onGrid(v[0] + step * Math.floor(rng.next() * count), step);
  }
  return out;
}

/** The reach a triad flow's numbers are drawn over. */
export interface TriadReach {
  /** Each triad's two numbers. */
  triads: readonly [number, number];
  /** Each turning pair's number. */
  turning: readonly [number, number];
  /** Each part's drive. */
  drive: readonly [number, number];
  pace: number;
}

/** A triad flow's many numbers for d parts, each drawn over its reach: every triad's, every turning pair's and every drive. */
export function triadNumbers(d: number, r: TriadReach): Record<string, number | readonly [number, number]> {
  const out: Record<string, number | readonly [number, number]> = { dims: d, pace: r.pace };
  for (const t of triadsOf(d)) {
    out[triadKey(t, 'a')] = r.triads;
    out[triadKey(t, 'b')] = r.triads;
  }
  for (const p of pairsOf(d)) out[pairKey(p)] = r.turning;
  for (let i = 1; i <= d; i++) out[driveKey(i)] = r.drive;
  return out;
}

/** The reach a shrinking-map cloud's numbers are drawn over. */
export interface CloudReach {
  /** Which base shapes: 1 a simplex, 2 a cross, 3 a cube. */
  base: readonly [number, number];
  /** Each part's size against the whole's. */
  ratio: readonly [number, number];
  /** Each map's twist in each plane, degrees. */
  twist: readonly [number, number];
}

/** A cloud's numbers in d dimensions, drawn over its reach: corners only (no edge midpoints), its spins as given. */
export function cloudNumbers(d: number, r: CloudReach, spin: Record<'omega1' | 'omega2', number | readonly [number, number]>): Record<string, number | readonly [number, number]> {
  return { base: r.base, dims: d, ratio: r.ratio, twist1: r.twist, ...(d >= 4 ? { twist2: r.twist } : {}), midpoints: 0, ...spin };
}

/** An entry as a body to place: its family, its middle numbers and its standard size. */
export const settingOf = (e: RecipeEntry): { generator: GeneratorId; params: Record<string, number>; radius: number } => ({
  generator: e.family,
  params: baseNumbers(e),
  radius: e.radius,
});

/** Who an object is (hidden): its family and the numbers it uses. Two sightings with the same are one object. */
export function identityOf(generator: string, params: Record<string, number>): string {
  const f = familyOf(generator);
  const keys = (f ? numbersInUse(f, params).map((x) => x.key) : Object.keys(params)).sort();
  return `${generator}:${keys.map((k) => `${k}=${params[k]}`).join(',')}`;
}

/** The recipe entry a body is one of (its family, its fixed numbers, its numbers within the ranges), or null. */
export function recipeEntryFor(recipe: Recipe, generator: string, params: Record<string, number>): { entry: RecipeEntry; index: number } | null {
  const index = recipe.findIndex(
    (e) =>
      e.family === generator &&
      Object.entries(e.numbers).every(([k, v]) => (typeof v === 'number' ? params[k] === v : params[k] >= v[0] - 1e-9 && params[k] <= v[1] + 1e-9)),
  );
  return index < 0 ? null : { entry: recipe[index], index };
}
