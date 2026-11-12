import { CATALOG_P2 } from '../content/catalog';
import { familyOf, numbersInUse, ruleLabel, ruleProblem } from './ruleFamilies';
import type { CatalogEntry } from './sectorGen';

// The force lab's motion rates (dev only): which of a sighting's numbers set its own motion, how far
// the lab's sliders reach, and the catalogue's natural range for each. Shared by the lab's Selected
// panel and the host, which refuses a rate out of reach.

export interface RateSpec {
  /** Its key in the sighting's params. */
  key: string;
  label: string;
  /** 'rad/s' rates show one turn's time beside them; the others are plain numbers. */
  unit: 'rad/s' | '';
  /** What it is, for the tooltip. */
  what: string;
  /** The catalogue's own value. */
  base: number;
  /** How far the slider reaches. */
  min: number;
  max: number;
  /** The catalogue's natural range (its value × its `vary`): the band shaded under the slider. */
  natural: [number, number];
}

/** How far a rate's slider reaches against the catalogue's value (the faint direction: absolute, and never 0). */
export const RATE_REACH = { low: 0.2, high: 4 } as const;
/** At 0 a 6-torus would be a 5-torus (its dimension changes): that is a change of kind, not of rate. */
export const FAINT_REACH = [0.01, 1] as const;

const RATES: Record<string, Omit<RateSpec, 'key' | 'base' | 'min' | 'max' | 'natural'>> = {
  omega1: { label: 'spin rate 1', unit: 'rad/s', what: 'Its turning in the xy-plane, radians a second: one of the two planes at right angles a 4D shape turns in at once' },
  omega2: { label: 'spin rate 2', unit: 'rad/s', what: 'Its turning in the zw-plane, radians a second: the second plane, at right angles to the first' },
  F: { label: 'forcing F', unit: '', what: 'How hard the flow is driven (Lorenz-96’s F): more forcing, wilder chaos and more motion energy' },
  w1: { label: 'rate 1', unit: 'rad/s', what: 'Its first winding rate round the torus, radians a second' },
  w2: { label: 'rate 2', unit: 'rad/s', what: 'Its second winding rate round the torus, radians a second (never in step with the first)' },
  faint: { label: 'faint direction', unit: '', what: 'How loud its sixth direction is, the one only a careful scan hears' },
  omega: { label: 'loop rate', unit: 'rad/s', what: 'How fast it goes round its loop, radians a second' },
};

/**
 * The catalogue entry a sighting is one of, and where it is in the catalogue: its generator, with
 * its N for Lorenz-96 and, for a torus, whether it has a faint direction.
 */
export function catalogEntryFor(generator: string, params: Record<string, number>): { entry: CatalogEntry; index: number } | null {
  const index = CATALOG_P2.findIndex(
    (e) => e.generator === generator && (generator !== 'lorenz96' || e.params.N === params.N) && (generator !== 'torusFlow' || !!e.params.faint === !!params.faint),
  );
  return index < 0 ? null : { entry: CATALOG_P2[index], index };
}

/** The rates of a sighting's own motion the lab can change, with their reach and natural range. */
export function rateSpecs(generator: string, params: Record<string, number>): RateSpec[] {
  const found = catalogEntryFor(generator, params);
  if (!found) return [];
  const { entry } = found;
  return Object.keys(RATES)
    .filter((key) => key in entry.params)
    .map((key) => {
      const base = entry.params[key];
      const [lo, hi] = entry.vary?.[key] ?? [1, 1];
      const [min, max] = key === 'faint' ? FAINT_REACH : [base * RATE_REACH.low, base * RATE_REACH.high];
      return { key, ...RATES[key], base, min, max, natural: [base * lo, base * hi] as [number, number] };
    });
}

/** Why these new rates can't be set (a key with no slider, or a value out of reach); null if they can. */
export function rateProblem(generator: string, params: Record<string, number>, rates: Record<string, number>): string | null {
  // A rule family's body: only its rate numbers keep its place, and the family must take the result.
  const family = familyOf(generator);
  if (family) {
    const inUse = numbersInUse(family, params);
    for (const key of Object.keys(rates)) {
      const x = inUse.find((n) => n.key === key);
      if (!x?.rate) return `${x?.label ?? key} is not one of its motion's rates: changing it makes another object`;
    }
    return Object.keys(rates).length ? ruleProblem(generator, { ...params, ...rates }) : 'no rates given';
  }
  const specs = rateSpecs(generator, params);
  for (const [key, v] of Object.entries(rates)) {
    const s = specs.find((x) => x.key === key);
    if (!s) return `${key} is not one of its motion's rates`;
    if (!Number.isFinite(v) || v < s.min * (1 - 1e-9) || v > s.max * (1 + 1e-9)) return `${s.label} reaches ${s.min} to ${s.max}`;
  }
  return Object.keys(rates).length ? null : 'no rates given';
}

const NAMES: Record<string, string> = { polytope24: '24-cell', polytope16cell: '16-cell', tesseract: 'tesseract', simplex5: '5-cell', periodicOrbit: 'loop' };

/** A catalogue object in plain words: "16-cell", "Lorenz-96 (N = 5)", "6-torus, faint", "loop". */
export function kindLabel(e: { generator: string; params: Record<string, number> }): string {
  if (familyOf(e.generator)) return ruleLabel(e.generator, e.params);
  if (e.generator === 'lorenz96') return `Lorenz-96 (N = ${e.params.N})`;
  if (e.generator === 'torusFlow') return e.params.faint ? '6-torus, faint' : 'torus';
  return NAMES[e.generator] ?? e.generator;
}

/** One full turn at this rate (radians a second), in words: "27.3 s" or "12.5 min". */
export function turnTime(radPerSecond: number): string {
  const s = (2 * Math.PI) / radPerSecond;
  return s < 600 ? `${s.toFixed(1)} s` : `${(s / 60).toFixed(1)} min`;
}
